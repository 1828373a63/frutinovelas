# Arquitectura

```
web/ (PWA, JS sin build)         server/ (Node 22 + Express + node:sqlite)
  js/app.js    router hash         index.js        app, seguridad HTTP, estáticos
  js/screens.js inicio, series,    db.js           esquema y helpers SQLite
               perfil, ajustes     security.js     hash (scrypt), tokens HMAC, límites, moderación
  js/studio.js IA + editores       content.js      catálogos y validadores (todo lo que entra se sanea)
  js/player.js reproductor         queries.js      métricas, popularidad, recomendaciones
  js/fruits.js personajes SVG      ai.js           proveedor de texto (Claude) + cuotas
  js/audio.js  música + voces      routes/*.js     users, series, social, discover, ai, admin
```

## Formato de un episodio (`episodes.scenes`, JSON)
`[{ setting, music, narration, cast:[nombre], lines:[{ who|null, text, emotion }] }]`
Es el contrato entre IA, editor y reproductor. Todo se valida en `sanitizeScenes`.

## Puntos de extensión
- **Imágenes con IA**: añadir `ai.generateImage()` y guardar la URL en `characters` (campo nuevo `image`); `player.js` y `fruits.js` ya centralizan el dibujo del personaje.
- **Voces con IA**: guardar audio por línea (almacenamiento de objetos) y reproducirlo en `Player.say()` en lugar de `Voice.speak()`.
- **Exportar a MP4**: renderizar las escenas en un canvas con `MediaRecorder` (cliente) o con un worker de servidor.
- **Pagos**: implementar `/api/billing/checkout` y un webhook que fije `users.plan` y `users.plan_until`; el resto (límites, exclusivos) ya consulta el plan.
- **Escala**: pasar SQLite a Postgres (las consultas son SQL estándar), límites de peticiones y vistas anónimas a Redis, archivos a almacenamiento de objetos.
- **Moderación**: `moderateExternal()` en `security.js` es el gancho para un servicio externo.
