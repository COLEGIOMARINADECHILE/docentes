/*
 * Conector con el servidor de Google Apps Script.
 * Ofrece la misma forma de trabajo que usaba la plataforma con Firebase
 * (collection, doc, set, update, delete, batch, onSnapshot), así el resto del código no cambia.
 *
 * - Al abrir, descarga todos los datos una vez.
 * - Cada 20 segundos (y al volver a la pestaña) trae solo lo que otros cambiaron.
 * - Si no hay internet, los cambios quedan en una cola en este navegador y se envían solos al volver la conexión.
 */
(function () {
  'use strict';

  var CLAVE_LOCAL = 'marina_servidor';
  var CLAVE_COLA = 'marina_cola_pendiente';
  var CLAVE_CACHE = 'marina_cache_v3';
  var INTERVALO = 30000;

  function leerConfig() {
    var fija = window.CONFIG_SERVIDOR || {};
    var local = {};
    try { local = JSON.parse(localStorage.getItem(CLAVE_LOCAL) || '{}'); } catch (e) { local = {}; }
    return { url: (fija.url || local.url || '').trim(), clave: (fija.clave || local.clave || '').trim(), fija: !!fija.url };
  }

  var estado = {
    rev: 0,
    datos: {},            // { coleccion: { id: documento } }
    oyentes: [],          // { col, id|null, fn }
    listo: null,
    conectado: false,
    pendientes: 0,
    mensaje: '',
    avisos: []
  };

  function copia(v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); }
  function esObjeto(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }

  function avisar() {
    var info = { conectado: estado.conectado, pendientes: estado.pendientes, mensaje: estado.mensaje, configurado: !!leerConfig().url, descargando: !estado.completo && !!leerConfig().url, progreso: window.PorcentajeCarga || 0 };
    estado.avisos.forEach(function (fn) { try { fn(info); } catch (e) { } });
  }

  /* ---------- Copia local (IndexedDB: admite bases grandes, a diferencia de localStorage) ---------- */

  function abrirIDB() {
    return new Promise(function (ok) {
      if (!window.indexedDB) return ok(null);
      var req = indexedDB.open('gestion_escolar_marina', 1);
      req.onupgradeneeded = function () { req.result.createObjectStore('cache'); };
      req.onsuccess = function () { ok(req.result); };
      req.onerror = function () { ok(null); };
    });
  }
  function leerIDB() {
    return abrirIDB().then(function (idb) {
      if (!idb) return null;
      return new Promise(function (ok) {
        var r = idb.transaction('cache', 'readonly').objectStore('cache').get('estado');
        r.onsuccess = function () { ok(r.result || null); };
        r.onerror = function () { ok(null); };
      });
    });
  }
  var temporizadorCache = null;
  function guardarCache() {
    clearTimeout(temporizadorCache);
    temporizadorCache = setTimeout(function () {
      abrirIDB().then(function (idb) {
        if (!idb) return;
        try { idb.transaction('cache', 'readwrite').objectStore('cache').put({ url: leerConfig().url, rev: estado.rev, datos: estado.datos }, 'estado'); } catch (e) { }
      });
    }, 1500);
  }
  function borrarCache() {
    abrirIDB().then(function (idb) { if (idb) try { idb.transaction('cache', 'readwrite').objectStore('cache').delete('estado'); } catch (e) { } });
  }

  /* ---------- Comunicación ---------- */

  function llamar(cuerpo) {
    var cfg = leerConfig();
    if (!cfg.url) return Promise.reject({ red: true, message: 'La plataforma aún no está conectada a su servidor de Apps Script.' });
    cuerpo.clave = cfg.clave;
    return fetch(cfg.url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(cuerpo),
      redirect: 'follow'
    }).then(function (r) { return r.text(); }, function () {
      throw { red: true, message: 'No hay conexión con el servidor.' };
    }).then(function (texto) {
      var j;
      try { j = JSON.parse(texto); } catch (e) { throw { red: true, message: 'El servidor no respondió como se esperaba. Revise que la implementación tenga acceso para "Cualquier persona".' }; }
      if (!j.ok) throw { red: false, message: j.error || 'Error del servidor.' };
      return j;
    });
  }

  /* ---------- Datos locales ---------- */

  function fusionar(base, extra) {
    var r = esObjeto(base) ? copia(base) : {};
    Object.keys(extra).forEach(function (k) {
      var v = extra[k];
      if (esOp(v)) r[k] = aplicarOp(r[k], v);
      else if (esObjeto(v) && esObjeto(r[k])) r[k] = fusionar(r[k], v);
      else r[k] = copia(v);
    });
    return r;
  }
  function esOp(v) { return esObjeto(v) && (v.__op === 'arrayUnion' || v.__op === 'arrayRemove'); }
  function aplicarOp(actual, op) {
    var lista = Array.isArray(actual) ? actual.slice() : [];
    var claves = lista.map(function (x) { return JSON.stringify(x); });
    op.valores.forEach(function (v) {
      var k = JSON.stringify(v), i = claves.indexOf(k);
      if (op.__op === 'arrayUnion' && i === -1) { lista.push(copia(v)); claves.push(k); }
      if (op.__op === 'arrayRemove' && i !== -1) { lista.splice(i, 1); claves.splice(i, 1); }
    });
    return lista;
  }
  function aplicarUpdate(doc, cambios) {
    var r = copia(doc || {});
    Object.keys(cambios).forEach(function (ruta) {
      var partes = ruta.split('.'), nodo = r;
      for (var i = 0; i < partes.length - 1; i++) {
        if (!esObjeto(nodo[partes[i]])) nodo[partes[i]] = {};
        nodo = nodo[partes[i]];
      }
      var u = partes[partes.length - 1], v = cambios[ruta];
      nodo[u] = esOp(v) ? aplicarOp(nodo[u], v) : copia(v);
    });
    return r;
  }

  function aplicarLocal(op) {
    var col = estado.datos[op.col] = estado.datos[op.col] || {};
    if (op.tipo === 'delete') delete col[op.id];
    else if (op.tipo === 'update') col[op.id] = aplicarUpdate(col[op.id], op.data);
    else if (op.merge && col[op.id]) col[op.id] = fusionar(col[op.id], op.data);
    else col[op.id] = fusionar({}, op.data);
  }

  function notificar(colecciones) {
    estado.oyentes.forEach(function (o) {
      if (colecciones && colecciones.indexOf(o.col) === -1) return;
      try { o.fn(); } catch (e) { console.error(e); }
    });
  }

  /* ---------- Cola sin conexión ---------- */

  // Cada cambio en espera recuerda a qué servidor iba. Lo hecho sin servidor (o para otro servidor)
  // nunca se envía a un servidor configurado después.
  function leerColaTodo() { try { return JSON.parse(localStorage.getItem(CLAVE_COLA) || '[]'); } catch (e) { return []; } }
  function leerCola() { var u = leerConfig().url; return leerColaTodo().filter(function (o) { return o.__url === u; }); }
  function encolar(ops) { var u = leerConfig().url; guardarCola(leerCola().concat(ops.map(function (o) { return Object.assign({}, o, { __url: u }); }))); }
  function sinMarca(o) { var c = Object.assign({}, o); delete c.__url; return c; }
  function guardarCola(c) {
    try { localStorage.setItem(CLAVE_COLA, JSON.stringify(c)); } catch (e) { }
    estado.pendientes = c.length;
    avisar();
  }

  var enviando = false;
  function vaciarCola() {
    var cola = leerCola();
    if (!cola.length || enviando) return Promise.resolve();
    enviando = true;
    if (!leerConfig().url) { enviando = false; return Promise.resolve(); }
    var lote = cola.slice(0, 150);
    return llamar({ accion: 'escribir', ops: lote.map(sinMarca) }).then(function (r) {
      guardarCola(leerCola().slice(lote.length));
      estado.conectado = true; estado.mensaje = '';
      enviando = false;
      return vaciarCola();
    }, function (err) {
      enviando = false;
      if (!err.red) {
        // El servidor rechazó el lote (por ejemplo, una clave cambiada): se deja de reintentar y se informa.
        estado.mensaje = 'El servidor rechazó cambios pendientes: ' + err.message;
      } else {
        estado.conectado = false;
      }
      avisar();
    });
  }

  /** Envía operaciones. Si no hay conexión, quedan en la cola y la promesa igual se cumple. */
  function enviar(ops) {
    ops.forEach(aplicarLocal);
    var cols = [];
    ops.forEach(function (o) { if (cols.indexOf(o.col) === -1) cols.push(o.col); });
    notificar(cols);
    guardarCache();
    var cfg = leerConfig();
    if (!cfg.url) {
      encolar(ops);
      return Promise.resolve({ enCola: true });
    }
    return llamar({ accion: 'escribir', ops: ops }).then(function (r) {
      estado.conectado = true; estado.mensaje = '';
      avisar();
      return { ok: true };
    }, function (err) {
      if (err.red) {
        estado.conectado = false;
        encolar(ops);
        return { enCola: true };
      }
      throw new Error(err.message);
    });
  }

  /* ---------- Sincronización ---------- */

  // Colecciones que se necesitan para mostrar el ingreso: llegan primero
  var PRIORITARIAS = ['main', 'data_portada'];
  var avisarParcial = null;
  estado.parcial = new Promise(function (ok) { avisarParcial = ok; });
  estado.completo = false;
  function listoPara(col) { return PRIORITARIAS.indexOf(col) !== -1 ? estado.parcial : estado.listo; }

  /** Descarga completa, por partes y de a varias a la vez (la primera vez en cada equipo). */
  function descargarPorPartes(alTenerPrioritarias) {
    return llamar({ accion: 'colecciones' }).then(function (r) {
      var rev = r.rev || 0;
      var datos = {};
      var tareas = [];
      var totalFilas = 0, leidas = 0;
      r.colecciones.forEach(function (c) {
        datos[c.nombre] = {};
        totalFilas += c.filas;
        // Partes más chicas para las planificaciones, que pesan mucho
        var porParte = c.nombre === 'data_planificaciones' ? 15 : (c.nombre === 'data_portada' ? 3 : 150);
        for (var inicio = 1; inicio <= c.filas; inicio += porParte) tareas.push({ col: c.nombre, inicio: inicio, cantidad: porParte });
      });
      tareas.sort(function (a, b) { return (PRIORITARIAS.indexOf(b.col) !== -1) - (PRIORITARIAS.indexOf(a.col) !== -1); });
      var pendientesPrioritarias = tareas.filter(function (t) { return PRIORITARIAS.indexOf(t.col) !== -1; }).length;
      var revisarPrioritarias = function () {
        if (pendientesPrioritarias === 0 && alTenerPrioritarias) {
          var parcial = {};
          PRIORITARIAS.forEach(function (c) { if (datos[c]) parcial[c] = datos[c]; });
          alTenerPrioritarias(parcial);
          alTenerPrioritarias = null;
        }
      };
      revisarPrioritarias();
      var siguiente = 0;
      var trabajador = function () {
        if (siguiente >= tareas.length) return Promise.resolve();
        var t = tareas[siguiente++];
        var intentar = function (n) {
          return llamar({ accion: 'leerParte', col: t.col, inicio: t.inicio, cantidad: t.cantidad }).catch(function (e) {
            if (n > 0) return new Promise(function (ok) { setTimeout(ok, 1500); }).then(function () { return intentar(n - 1); });
            throw e;
          });
        };
        return intentar(2).then(function (parte) {
          Object.keys(parte.docs).forEach(function (id) { datos[t.col][id] = parte.docs[id]; });
          leidas += t.cantidad;
          window.PorcentajeCarga = Math.min(99, Math.round(leidas * 100 / Math.max(totalFilas, 1)));
          if (PRIORITARIAS.indexOf(t.col) !== -1) { pendientesPrioritarias--; revisarPrioritarias(); }
          else avisar();
          return trabajador();
        });
      };
      var simultaneas = [];
      for (var i = 0; i < 5; i++) simultaneas.push(trabajador());
      return Promise.all(simultaneas).then(function () { return { rev: rev, datos: datos }; });
    });
  }

  function cargarTodo() {
    // Lo que quedó en la cola se vuelve a aplicar encima de lo descargado
    var reaplicar = function () { leerCola().forEach(aplicarLocal); estado.pendientes = leerCola().length; };
    var cfg = leerConfig();
    localStorage.removeItem(CLAVE_CACHE); // copia antigua en localStorage: ya no se usa
    var liberarIngreso = function () { if (avisarParcial) { avisarParcial(); avisarParcial = null; } };
    return leerIDB().then(function (c) {
      var hayCopia = c && c.datos && c.url === cfg.url && cfg.url;
      if (c && c.datos && c.url === cfg.url) { estado.datos = c.datos; estado.rev = c.rev || 0; }
      if (!cfg.url) { reaplicar(); liberarIngreso(); avisar(); return; }
      if (hayCopia) {
        // Ya hay copia en este equipo: el ingreso aparece al instante y luego llegan los cambios
        reaplicar();
        liberarIngreso();
        return llamar({ accion: 'cambios', desde: estado.rev }).then(function (r) {
          r.cambios.forEach(function (x) { (estado.datos[x.col] = estado.datos[x.col] || {})[x.id] = x.doc; });
          r.eliminados.forEach(function (x) { if (estado.datos[x.col]) delete estado.datos[x.col][x.id]; });
          estado.rev = r.rev;
          estado.conectado = true;
        });
      }
      return descargarPorPartes(function (parcial) {
        Object.keys(parcial).forEach(function (col) { estado.datos[col] = parcial[col]; });
        reaplicar();
        estado.conectado = true;
        liberarIngreso();
        avisar();
      }).then(function (r) {
        // Lo escrito mientras se descargaba queda en el servidor: se trae enseguida con «cambios»
        estado.datos = r.datos;
        estado.rev = r.rev;
        estado.conectado = true;
      });
    }).then(function () {
      reaplicar();
      estado.completo = true;
      liberarIngreso();
      guardarCache();
      notificar(null);
      avisar();
      vaciarCola().then(traerCambios);
    }, function (err) {
      estado.conectado = false;
      estado.completo = true;
      estado.mensaje = err.message || 'No hay conexión con el servidor.';
      reaplicar();
      liberarIngreso();
      notificar(null);
      avisar();
    });
  }

  function traerCambios() {
    if (!leerConfig().url || document.hidden || !estado.completo) return;
    vaciarCola().then(function () {
      if (leerCola().length) return;
      return llamar({ accion: 'cambios', desde: estado.rev }).then(function (r) {
        estado.conectado = true;
        if (!r.cambios.length && !r.eliminados.length) { estado.rev = r.rev; avisar(); return; }
        var cols = [];
        r.cambios.forEach(function (c) {
          (estado.datos[c.col] = estado.datos[c.col] || {})[c.id] = c.doc;
          if (cols.indexOf(c.col) === -1) cols.push(c.col);
        });
        r.eliminados.forEach(function (c) {
          if (estado.datos[c.col]) delete estado.datos[c.col][c.id];
          if (cols.indexOf(c.col) === -1) cols.push(c.col);
        });
        estado.rev = r.rev;
        guardarCache();
        notificar(cols);
        avisar();
      }, function (err) {
        if (err.red) estado.conectado = false; else estado.mensaje = err.message;
        avisar();
      });
    });
  }

  /* ---------- API con la forma de Firestore ---------- */

  function nombreCol(ruta) { return ruta[ruta.length - 1]; }

  function Instantanea(id, datos) {
    this.id = id;
    this.exists = datos !== undefined;
    this._d = datos;
  }
  Instantanea.prototype.data = function () { return copia(this._d); };

  function RefDoc(ruta) { this.ruta = ruta; this.col = ruta[ruta.length - 2]; this.id = String(ruta[ruta.length - 1]); }
  RefDoc.prototype.collection = function (n) { return new RefCol(this.ruta.concat(n)); };
  RefDoc.prototype._leer = function () { return (estado.datos[this.col] || {})[this.id]; };
  RefDoc.prototype.get = function () {
    var self = this;
    return listoPara(this.col).then(function () { return new Instantanea(self.id, self._leer()); });
  };
  RefDoc.prototype.set = function (data, opc) { return enviar([{ tipo: 'set', col: this.col, id: this.id, data: limpiar(data), merge: !!(opc && opc.merge) }]); };
  RefDoc.prototype.update = function (data) { return enviar([{ tipo: 'update', col: this.col, id: this.id, data: limpiar(data) }]); };
  RefDoc.prototype.delete = function () { return enviar([{ tipo: 'delete', col: this.col, id: this.id }]); };
  RefDoc.prototype.onSnapshot = function (fn) {
    var self = this;
    var o = { col: this.col, fn: function () { fn(new Instantanea(self.id, self._leer())); } };
    estado.oyentes.push(o);
    listoPara(this.col).then(o.fn);
    return function () { estado.oyentes = estado.oyentes.filter(function (x) { return x !== o; }); };
  };

  function RefCol(ruta) { this.ruta = ruta; this.col = nombreCol(ruta); }
  RefCol.prototype.doc = function (id) { return new RefDoc(this.ruta.concat(String(id))); };
  RefCol.prototype._snap = function () {
    var docs = estado.datos[this.col] || {};
    var lista = Object.keys(docs).map(function (id) { return new Instantanea(id, docs[id]); });
    return { docs: lista, size: lista.length, empty: !lista.length, forEach: function (f) { lista.forEach(f); } };
  };
  RefCol.prototype.get = function () { var s = this; return listoPara(this.col).then(function () { return s._snap(); }); };
  RefCol.prototype.onSnapshot = function (fn) {
    var self = this;
    var o = { col: this.col, fn: function () { fn(self._snap()); } };
    estado.oyentes.push(o);
    listoPara(this.col).then(o.fn);
    return function () { estado.oyentes = estado.oyentes.filter(function (x) { return x !== o; }); };
  };

  function Lote() { this.ops = []; }
  Lote.prototype.set = function (ref, data, opc) { this.ops.push({ tipo: 'set', col: ref.col, id: ref.id, data: limpiar(data), merge: !!(opc && opc.merge) }); return this; };
  Lote.prototype.update = function (ref, data) { this.ops.push({ tipo: 'update', col: ref.col, id: ref.id, data: limpiar(data) }); return this; };
  Lote.prototype.delete = function (ref) { this.ops.push({ tipo: 'delete', col: ref.col, id: ref.id }); return this; };
  Lote.prototype.commit = function () { return this.ops.length ? enviar(this.ops) : Promise.resolve(); };

  // Quita valores `undefined` (Firestore los rechazaba; aquí se descartan igual)
  function limpiar(v) {
    if (esOp(v)) return v;
    return JSON.parse(JSON.stringify(v === undefined ? {} : v));
  }

  var db = {
    collection: function (n) { return new RefCol([n]); },
    batch: function () { return new Lote(); },
    enablePersistence: function () { return Promise.resolve(); }
  };

  window.ServidorMarina = {
    db: db,
    config: leerConfig,
    guardarConfig: function (url, clave) {
      // Al conectar con un servidor distinto, lo que quedó guardado solo en este equipo se descarta:
      // así nunca se suben datos de prueba encima de la base real.
      if (String(url || '').trim() !== leerConfig().url) {
        localStorage.removeItem(CLAVE_COLA);
        borrarCache();
        localStorage.removeItem('marina_db_split_v2');
      }
      localStorage.setItem(CLAVE_LOCAL, JSON.stringify({ url: String(url || '').trim(), clave: String(clave || '').trim() }));
    },
    probar: function (url, clave) {
      return fetch(String(url).trim(), {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ accion: 'ping', clave: String(clave).trim() }), redirect: 'follow'
      }).then(function (r) { return r.json(); });
    },
    /** Llama a una acción del servidor que no es de datos (por ejemplo, leer un Excel desde un enlace). */
    consultar: function (cuerpo) { return llamar(Object.assign({}, cuerpo)); },
    alCambiarEstado: function (fn) { estado.avisos.push(fn); avisar(); return function () { estado.avisos = estado.avisos.filter(function (x) { return x !== fn; }); }; },
    sincronizar: traerCambios,
    /** Todo lo guardado, en el mismo formato que produce migrar.html */
    exportar: function () {
      return { formato: 'gestion-escolar-marina', version: 1, fecha: new Date().toISOString(), origen: 'apps-script', colecciones: copia(estado.datos) };
    },
    /** Sube un respaldo (formato de migrar.html). No borra nada: agrega o reemplaza documento por documento. */
    importar: function (respaldo, alAvanzar) {
      var cols = (respaldo && respaldo.colecciones) || {};
      var ops = [];
      Object.keys(cols).forEach(function (c) {
        Object.keys(cols[c] || {}).forEach(function (id) { ops.push({ tipo: 'set', col: c, id: id, data: cols[c][id], merge: false }); });
      });
      var hechos = 0;
      var siguiente = function () {
        if (hechos >= ops.length) return Promise.resolve(ops.length);
        // Lotes de hasta ~3 MB: algunas planificaciones pesan más de 500 KB
        var lote = [], peso = 0;
        for (var i = hechos; i < ops.length && lote.length < 60; i++) {
          var n = JSON.stringify(ops[i].data).length;
          if (lote.length && peso + n > 3000000) break;
          lote.push(ops[i]); peso += n;
        }
        return llamar({ accion: 'escribir', ops: lote }).then(function () {
          lote.forEach(aplicarLocal);
          hechos += lote.length;
          if (alAvanzar) alAvanzar(hechos, ops.length);
          return siguiente();
        });
      };
      return siguiente().then(function (n) { guardarCache(); notificar(null); return n; }, function (e) { throw new Error(e.message); });
    }
  };

  // Lo mínimo de "firebase" que la plataforma usa
  window.firebase = {
    apps: [true],
    initializeApp: function () { },
    firestore: Object.assign(function () { return db; }, {
      FieldValue: {
        arrayUnion: function () { return { __op: 'arrayUnion', valores: Array.prototype.slice.call(arguments) }; },
        arrayRemove: function () { return { __op: 'arrayRemove', valores: Array.prototype.slice.call(arguments) }; }
      }
    }),
    auth: function () { return { signInAnonymously: function () { return Promise.resolve(); }, signInWithCustomToken: function () { return Promise.resolve(); } }; }
  };

  estado.listo = cargarTodo();
  setInterval(traerCambios, INTERVALO);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) traerCambios(); });
  window.addEventListener('online', function () { vaciarCola().then(traerCambios); });
})();
