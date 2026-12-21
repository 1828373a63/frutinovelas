import { ttsRouter, ttsProvider } from './tts.js';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadUser } from './security.js';
import { HttpError } from './content.js';
import users from './routes/users.js';
import series from './routes/series.js';
import social from './routes/social.js';
import discover from './routes/discover.js';
import aiRoutes from './routes/ai.js';
import admin from './routes/admin.js';
import { seedIfEmpty } from './seed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(__dirname, '..', 'web');

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; media-src 'self' data: blob:; connect-src 'self'; manifest-src 'self'; worker-src 'self'",
    });
    next();
  });
  // CORS: solo para la app nativa (WebView de Capacitor) y orígenes extra definidos en CORS_ORIGINS.
  const allowed = new Set(['https://localhost', 'http://localhost', 'capacitor://localhost', ...(process.env.CORS_ORIGINS || '').split(',').filter(Boolean)]);
  app.use('/api', (req, res, next) => {
    const o = req.headers.origin;
    if (o && allowed.has(o)) {
      res.set({ 'Access-Control-Allow-Origin': o, Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'Access-Control-Max-Age': '600' });
      if (req.method === 'OPTIONS') return res.sendStatus(204);
    }
    next();
  });
  app.use(express.json({ limit: '900kb' }));
  app.get('/api/health', (_req, res) => res.json({ ok: true, tts: !!ttsProvider() }));
  app.use('/api', ttsRouter);
  app.use('/api', loadUser, discover, users, series, social, aiRoutes, admin);
  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Ruta no encontrada.')));
  app.use(express.static(WEB, { extensions: ['html'], setHeaders: (res, p) => { if (p.endsWith('sw.js')) res.set('Cache-Control', 'no-cache'); } }));
  app.get('*', (_req, res) => res.sendFile(path.join(WEB, 'index.html')));
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, ...err.extra });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'El archivo o los datos son demasiado grandes.' });
    if (err instanceof SyntaxError && 'body' in err) return res.status(400).json({ error: 'JSON no válido.' });
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor.' });
  });
  return app;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  seedIfEmpty();
  const port = +process.env.PORT || 3000;
  createApp().listen(port, () => console.log(`Frutinovelas en http://localhost:${port}`));
}
