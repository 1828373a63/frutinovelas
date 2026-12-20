// Copia la app web a www/ y escribe la URL de tu servidor en config.js.
// Uso: FN_API_URL=https://tu-servidor.com npm run apk
import fs from 'node:fs';
import path from 'node:path';
const url = (process.env.FN_API_URL || '').replace(/\/+$/, '');
if (!/^https:\/\/[^/]+/.test(url)) {
  console.error('Falta FN_API_URL con la dirección HTTPS de tu servidor. Ej: FN_API_URL=https://frutinovelas.onrender.com npm run apk');
  process.exit(1);
}
const src = path.resolve('..', 'web');
const dst = path.resolve('www');
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true });
fs.rmSync(path.join(dst, 'sw.js'), { force: true });
fs.writeFileSync(path.join(dst, 'config.js'), `window.FN_API_BASE = ${JSON.stringify(url)};\n`);
console.log(`Web copiada a www/ con servidor ${url}`);
