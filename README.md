# 🍓 Frutinovelas

Plataforma para **ver, crear con IA, editar y compartir frutinovelas** (telenovelas de frutas).
Backend real (Node + Express + SQLite) y app móvil instalable (PWA) para Android e iOS.

## Arrancar

```bash
npm install
npm start            # http://localhost:3000
npm test             # 19 pruebas de punta a punta contra el servidor real
```

Requiere Node 22.13 o superior. La primera vez se siembran 5 series de ejemplo y se crea la cuenta
oficial `frutinovelas` (contraseña en `data/admin-password.txt`, o la que pongas en `ADMIN_PASSWORD`).

## Variables de entorno

| Variable | Para qué |
|---|---|
| `ANTHROPIC_API_KEY` | Activa la IA (historias, personajes, reescritura de escenas). Sin ella, la IA responde un error claro: no hay IA falsa. |
| `FRUTI_AI_MODEL` | Modelo a usar (por defecto `claude-sonnet-5-5`). |
| `JWT_SECRET` | Secreto para las sesiones (obligatorio en producción). |
| `DB_PATH` | Ruta de la base SQLite (por defecto `data/frutinovelas.db`). |
| `ADMIN_PASSWORD`, `ADMIN_EMAIL` | Cuenta oficial/administradora inicial. |
| `DEV_FREE_PREMIUM=1` | Solo pruebas: permite activar Premium sin pagar. |
| `PORT` | Puerto (3000). |

## Qué hay en este MVP (todo conectado al backend)

- **Inicio**: continuar viendo, últimos estrenos, populares, tendencias semanales, recomendadas (según tu historial, favoritos y seguidos), más vistas, 10 categorías.
- **Reproductor vertical** a pantalla completa: escenas animadas con personajes, voces, música, subtítulos, episodio anterior/siguiente (o deslizar), me gusta, comentarios, compartir, seguir serie, favoritos, historial con reanudación, información de personajes, reproducción automática opcional.
- **Crear con IA**: idea + género + categoría + personajes (frutas, personalizados a mano o con IA) → serie con episodios y escenas como borrador.
- **Editor**: diálogos, personajes (apariencia y voz), escenarios, música, narración, orden de escenas y episodios, temporadas, portada, descripción, vista previa antes de publicar, reescritura de escenas con IA.
- **Comunidad**: perfiles (foto, usuario, bio, color), seguidores/seguidos, me gusta y comentarios recibidos, favoritos, listas personalizadas, ranking de creadores, descubrir creadores, notificaciones de nuevos episodios.
- **Moderación y privacidad**: filtro de lenguaje, denuncias (3 denunciantes ocultan el contenido hasta revisión), panel de admin, series públicas/no listadas/privadas, perfil privado, borrado de cuenta.
- **Monetización preparada**: planes Gratis/Premium con límites reales (cuota diaria de IA, episodios por generación, nº de series, colores de perfil, series exclusivas).

## Lo que es honesto saber

- **Imágenes de personajes**: se dibujan como SVG paramétrico (fruta + color + accesorio + emoción), no con un modelo de imágenes.
- **Voces**: usan la síntesis de voz del dispositivo (Web Speech). Varían según el teléfono; si no hay voces, se muestran subtítulos con tiempo de lectura.
- **"Videos animados"**: son escenas animadas reproducidas en la app, no archivos de video MP4. Exportar a MP4 y usar un proveedor de imágenes/voz con IA son las siguientes mejoras (ver `ARQUITECTURA.md`).
- **Música**: es original, generada en el dispositivo (sin derechos de autor). Subir música de terceros requeriría un sistema de licencias.
- **Pagos**: la estructura de planes funciona, pero **no hay pasarela conectada** (`/api/billing/checkout` devuelve 501 en producción).
- **Notificaciones**: dentro de la app. Las notificaciones push del sistema requieren FCM/APNs (al empaquetar con Capacitor).
- **Moderación**: el filtro por lista es un primer nivel; en producción conviene sumar un servicio externo y revisión humana.

## Publicar en internet

Cualquier hosting con Node 22 y un disco persistente (por ejemplo Render, Railway o Fly.io): comando `npm start`, y define `JWT_SECRET`, `ANTHROPIC_API_KEY`, `ADMIN_PASSWORD`. La base SQLite vive en `data/`: monta ahí un disco persistente.

## App de Android (APK)

La carpeta `mobile/` es un proyecto Android (Capacitor) ya generado: empaqueta la app y se conecta a **tu servidor**, así que primero hay que publicar el backend en una URL HTTPS (ver arriba).

**Opción A, sin instalar nada (GitHub Actions):** sube esta carpeta a un repositorio de GitHub, entra en *Actions → Compilar APK de Android → Run workflow*, escribe la URL de tu servidor y descarga `app-debug.apk` de los artefactos. Instálalo en el teléfono (permite "instalar apps desconocidas").

**Opción B, en tu computadora** (Node 22, JDK 21 y Android SDK / Android Studio):

```bash
cd mobile
npm install
FN_API_URL=https://tu-servidor.com npm run apk
# APK: mobile/android/app/build/outputs/apk/debug/app-debug.apk
```

Para Google Play hay que firmar un `.aab` (`npm run aab`) con tu propia clave de firma. Si usas otro dominio de origen para el panel web, agrégalo en `CORS_ORIGINS` del servidor.

Para iOS el mismo proyecto sirve con `npx cap add ios`, pero requiere una Mac con Xcode.

## Voces realistas (opcional)

Sin configuración, la app usa las voces del dispositivo. Para voces neuronales (una distinta por personaje, con emoción), definí en el servidor **una** de estas opciones:

- `AZURE_SPEECH_KEY` + `AZURE_SPEECH_REGION` (Azure Speech; voces es-AR, es-MX, es-ES, es-CO; incluye cupo gratuito mensual).
- `OPENAI_API_KEY` (modelo `gpt-4o-mini-tts`, configurable con `OPENAI_TTS_MODEL`).

Opcionales: `TTS_DAILY_CHARS` (tope diario de caracteres, 200000 por defecto) y `TTS_CACHE_DIR`. El audio generado se guarda en caché para no volver a pagar la misma línea.
