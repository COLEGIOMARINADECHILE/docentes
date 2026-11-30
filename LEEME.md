# Gestión Escolar · Colegio Marina de Chile

La página se publica en **GitHub Pages** y los datos se guardan en una **Hoja de cálculo de Google** a través de **Google Apps Script**.

## Qué va en cada lugar

```
gestion-escolar-marina/
├── subir-a-github/        → TODO esto va a GitHub (es la página)
│   ├── index.html
│   ├── css/  (tokens.css, app.css)
│   └── js/   (servidor.js)
├── apps-script/           → va a Apps Script (NO a GitHub)
│   └── Code.gs
├── herramientas/          → se queda en su computador (NO a GitHub)
│   └── migrar.html        (traspaso desde Firebase; ya se usó)
├── original/              → la página antigua, solo como respaldo
└── LEEME.md
```

| Carpeta | Destino | Estado |
| --- | --- | --- |
| `subir-a-github/` | Repositorio de GitHub, con GitHub Pages | Pendiente: subir |
| `apps-script/Code.gs` | Editor de Apps Script de la Hoja «Gestión Escolar Marina – datos» | Hecho: está implementado y con los datos |
| `herramientas/migrar.html` | Su computador | Hecho: los datos de Firebase ya se traspasaron |

## Subir la página a GitHub

1. En GitHub cree un repositorio (por ejemplo `gestion-escolar`).
2. **Add file › Upload files** y arrastre **el contenido** de `subir-a-github/`: el archivo `index.html` y las carpetas `css` y `js`. `index.html` debe quedar en la raíz del repositorio, no dentro de otra carpeta.
3. **Commit changes**.
4. **Settings › Pages › Build and deployment › Deploy from a branch › main / (root) › Save**.
5. En uno o dos minutos la página queda en `https://<usuario>.github.io/<repositorio>/`. También puede mostrarla dentro de Google Sites con un bloque «Insertar › Por URL».

Cuando cambie algo de la página, vuelva a subir solo el archivo modificado a la misma ruta.

**No suba** a GitHub: `Code.gs`, `migrar.html`, la carpeta `original/` ni ningún archivo `.json` de respaldo (contienen las claves de los usuarios).

## Apps Script (ya instalado)

- El código del servidor está en `apps-script/Code.gs`. Si algún día lo cambia: péguelo en el editor de Apps Script, guarde y use **Implementar › Gestionar implementaciones › Editar › Versión nueva**. La URL `/exec` no cambia.
- La URL y la clave del servidor ya están escritas al comienzo de `subir-a-github/index.html`, en `window.CONFIG_SERVIDOR`.
- Copia de seguridad: ejecute la función `respaldoEnDrive` en Apps Script (se puede programar con un activador semanal), o use **Respaldo de datos** dentro de la plataforma.
- Si la clave se filtra: ejecute `cambiarClave` y escriba la nueva clave en `index.html`.

## Traspaso desde Firebase (ya hecho)

`herramientas/migrar.html` lee Firebase y sube todo a Apps Script. Ya se usó: se traspasaron 2.414 documentos. Solo vuelva a usarlo si alguien siguió trabajando en la página antigua y quiere traer esos cambios (lo ya subido se reemplaza, no se duplica). Ábralo con doble clic.
## Años de trabajo

- En la **barra superior**, el selector **Año** cambia el año que se ve: carga académica, cronogramas, planificaciones y evaluaciones. Cada persona puede revisar años anteriores sin afectar a los demás.
- El botón de la izquierda de la barra superior pliega el menú lateral (quedan solo los íconos) para trabajar con más espacio. En celular abre el menú.
- En **Administración académica › Años de trabajo** (UTP): crear un año nuevo, ver cuánto hay en cada año y elegir el **año activo**, que es el que todos ven al entrar.
- **Traspasar la carga académica:** elija el año de origen y el de destino. Toda la carga viene marcada, agrupada por docente: desmarque a quien no sigue (o un curso puntual) o cambie el docente de un curso, y pulse **Traspasar**. Lo que ya existe en el año de destino no se duplica.

## Base curricular (unidades base para planificar)

En **Administración académica › Base curricular** (UTP):

1. **Cargar o actualizar el Excel** «Base de datos curricular» (programas de 1° básico a 4° medio). La plataforma lee las unidades, los OA con su texto, contenidos, actividades sugeridas, indicadores, habilidades y actitudes, y propone a qué asignatura de la plataforma corresponde cada una. Revise la tabla, cambie lo que no calce y pulse **Actualizar**.
   - Cada vez que ajuste el Excel, vuelva a subirlo: con la casilla **Actualizar** marcada (viene marcada), lo que trae el Excel queda como la base definitiva de ese año. Las unidades base de esas asignaturas y niveles que ya no vienen en el Excel se quitan.
   - Las planificaciones de los docentes **nunca** se tocan: son registros distintos (llevan la letra del curso).
2. **Cobertura:** una fila por asignatura y nivel con su estado (Completa, Incompleta, Sin base), qué elementos le faltan y qué docentes la tienen asignada. «Ver solo lo que falta» deja solo lo pendiente.
3. **Editar unidades:** en la misma fila, UTP completa o corrige las unidades (título, OA, contenidos, actividades, indicadores, habilidades, actitudes y sesiones), agrega o quita unidades.

El docente no tiene que copiar nada: al abrir su cronograma o una unidad que aún no ha planificado, ya aparece la base y él la ajusta. Si el año en que trabaja no tiene base, se usa la de otro año (por ejemplo, la cargada para 2027). Lo que el docente ya planificó no se reemplaza.

En el editor de la unidad, el **Banco de OA del programa** muestra todos los OA de su asignatura y nivel: los que ya están en la unidad aparecen como «Ya está» y el resto se suma con «Agregar».

## Contexto del curso desde la ficha de traspaso (Convivencia)

Al planificar una unidad, el «Contexto del curso» se completa solo con la ficha de traspaso del curso del año anterior (por ejemplo, para 4° Básico A 2027 se usa la ficha de 3° Básico A 2026). Solo se leen las secciones del curso como grupo: trayectoria, fortalezas y desafíos pedagógicos y de convivencia, ritmo de trabajo, convivencia y talleres. Nunca se leen las secciones con estudiantes (focalización, PIE, riesgo, disciplina, asistencia, socioemocional, matrícula, aprendizaje, DIA, rendimiento).

Para activarlo, una sola vez:

1. En el proyecto de **Convivencia** (`CONVIVENCIA ESCOLAR/apps-script/Code.gs`) ya quedó agregada la acción `contextoPlanificacion`. Pegue ese `Code.gs` en el editor de Apps Script de Convivencia y guarde.
2. Ejecute la función **crearClavePlanificacion** y copie la clave que aparece en el registro.
3. **Implementar › Gestionar implementaciones › Editar › Versión nueva › Implementar** (la URL no cambia).
4. En esta plataforma, como UTP: **Respaldo de datos › Fichas de traspaso (Convivencia)**, pegue la clave y pulse **Probar y guardar**.

Si la unidad ya tiene contexto escrito, no se reemplaza: aparece el botón **Agregar la ficha al contexto**, y «Ver ficha» la muestra completa.
## Portada (pantalla de ingreso)

- **Fotos de la portada** (menú lateral, para Administración, UTP y Dirección): suba todas las fotos que quiera, de a varias a la vez. Se ajustan solas (1600 px, JPEG) para cargar rápido. Puede ordenarlas con las flechas o quitarlas.
- En el ingreso, cada foto se arma en cuadros sobre un fondo difuso de la misma foto y cambia cada 7 segundos. Los puntos permiten elegir una foto y el botón de pausa detiene el cambio. Si el equipo tiene activado «reducir movimiento», las fotos aparecen sin animación.
- La conexión con el servidor ya no aparece en la portada (solo aparecería si la página no tuviera servidor configurado).

## Ingreso más rápido

- **Primera vez en un equipo:** el ingreso aparece apenas llegan la configuración, los usuarios y las fotos (segundos). Las planificaciones, evaluaciones y cronogramas siguen descargándose mientras la persona escribe su clave; el menú muestra «Descargando datos…» con el porcentaje.
- **Las veces siguientes:** el ingreso aparece al instante con la copia guardada en el equipo, y luego llegan solo los cambios.
## Cómo trabaja la plataforma ahora

- **Después:** cada 30 segundos, y al volver a la pestaña, trae solo lo que otros cambiaron.
- **Sin internet:** los cambios quedan en una cola y se envían solos al volver la conexión. El menú lateral muestra el estado («Guardado en el servidor», «N cambios esperando conexión»).
- **Respaldo:** Administrador, UTP y Dirección tienen **Respaldo de datos** en el menú: descarga todo en un `.json` o restaura uno. También puede ejecutar la función `respaldoEnDrive` en Apps Script para dejar una copia en Drive (se puede programar con un activador semanal).
- La subida de documentos a Drive sigue usando el mismo Apps Script de Drive que ya tenía (`DRIVE_UPLOAD_URL` en `subir-a-github/index.html`). No cambió.

## Qué cambió en la página

- Menú lateral único, también en celular (antes en celular no había menú ni botón para salir).
- UTP y Dirección tenían dos entradas que abrían lo mismo («Escritorio» y «Gestión Académica»); ahora es una. El Administrador también tenía una entrada repetida.
- Escritorio docente: un solo panel de avance (antes había dos que mostraban casi lo mismo), los cursos en una grilla clara y las 11 herramientas agrupadas en Planificar, Evaluar, Mi seguimiento y Colegio. UTP ve ese mismo panel en la vista espejo.
- Administración académica: 15 botones sueltos agrupados en Día a día, Estructura del año, Calendario y reglas, y Sello institucional, con nombres claros.
- Se quitaron dos bloques que nunca se mostraban (una segunda copia de «Límites de evaluación» y otra de «Grupos electivos») y el reporte PIE, que estaba escrito dos veces, ahora es uno solo para el panel PIE y para UTP.
- Diseño nuevo: azul institucional para acciones, rojo para alertas, franja tricolor, letra Plus Jakarta Sans y un color e ícono por asignatura en las tarjetas de curso, con el avance de cada una. El escritorio docente abre con un saludo, las cifras de avance y «Mis cursos».
- Los colores viven en `subir-a-github/css/tokens.css`: cambiar un valor ahí cambia toda la plataforma.

Todas las funciones siguen: cronogramas, planificación con asistente, importación entre colegas, evaluaciones y límites, resultados, cobertura, monitoreo con reporte PDF y firmas, portafolio, fotocopias, requerimientos, calendario, folios, PIE, centro de copiado y calendario público.

## Advertencia sobre seguridad

Igual que antes con Firebase, el ingreso se valida en el navegador y las claves de los usuarios se guardan sin cifrar. Quien tenga la URL y la clave del servidor (están escritas en `index.html`, y en un repositorio público cualquiera puede leerlas) puede leer y modificar los datos. Para reducir el riesgo: use un repositorio privado (GitHub Pages privado requiere plan pagado) o un hosting con dirección no listada (Netlify, Cloudflare Pages), y cambie la clave con la función `cambiarClave` si se filtra. Si la plataforma va a guardar datos personales de estudiantes, conviene mover el ingreso al Apps Script con cuentas institucionales de Google.
