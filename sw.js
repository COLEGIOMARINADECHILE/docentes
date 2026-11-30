// Gestión Escolar no usa modo sin conexión.
// Este archivo reemplaza a un sw.js subido por error: borra lo que haya guardado
// en el navegador, se da de baja y recarga las pestañas abiertas con la página correcta.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (evento) => {
  evento.waitUntil((async () => {
    const claves = await caches.keys();
    await Promise.all(claves.map((c) => caches.delete(c)));
    await self.registration.unregister();
    const ventanas = await self.clients.matchAll({ type: 'window' });
    ventanas.forEach((v) => v.navigate(v.url));
  })());
});
