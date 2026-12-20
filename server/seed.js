// Contenido inicial: series escritas a mano para que la app no arranque vacía.
// Se publican desde la cuenta oficial. No incluye vistas, likes ni usuarios inventados.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { get, run, now } from './db.js';
import { hashPassword } from './security.js';
import { createSeries, createEpisode, publishEpisode, charsOf } from './routes/series.js';
import { seriesById } from './queries.js';

// [nombre, fruta, accesorio, personalidad, pitch, rate]
const S = [
  {
    title: 'Fresita y el Banano Prohibido', cat: 'prohibido', fruit: 'fresa', color: '#ff3b5c',
    desc: 'Dos familias rivales del mismo mercado. Un amor que no debería existir.',
    tags: ['amor', 'familias', 'mercado'],
    chars: [['Fresita', 'fresa', 'lazo', 'Dulce, soñadora y terca', 1.5, 1.05], ['Bruno Banana', 'banana', 'sombrero', 'Galán de buen corazón', 0.9, 1], ['Doña Manzana', 'manzana', 'none', 'Madre estricta de Fresita', 0.7, 0.9]],
    eps: [
      ['Miradas en el mercado', 'Fresita conoce a Bruno justo cuando sus familias discuten.', [
        ['mercado', 'romance', 'Un domingo cualquiera en el Gran Mercado de las Frutas.', [['Fresita', 'happy', '¡Qué día tan hermoso para vender mermelada!'], ['Bruno Banana', 'love', 'Perdón, ¿tú eres la hija de los Rojos? Eres... bellísima.'], ['Fresita', 'shock', '¡Shhh! Si mi madre te escucha, nos pica en trocitos!']]],
        ['mercado', 'drama', '', [['Doña Manzana', 'angry', '¡Fresita! ¿Hablando con un Amarillo? ¡Qué vergüenza!'], ['Fresita', 'sad', 'Mamá, solo me preguntó la hora...'], ['Doña Manzana', 'angry', 'En esta familia no se pierde el tiempo con bananas.']]],
        ['noche', 'romance', 'Esa noche, bajo la luna, llegó una nota misteriosa.', [['Bruno Banana', 'love', 'Te espero en la fuente a medianoche. No faltes.'], ['Fresita', 'love', 'Voy a ir... aunque me cueste la vida.']]],
      ]],
      ['La fuente a medianoche', 'Los enamorados se escapan, pero alguien los vigila.', [
        ['noche', 'romance', '', [['Fresita', 'happy', 'Llegaste. Pensé que era un sueño.'], ['Bruno Banana', 'love', 'Cada banana tiene su fresa. Y yo encontré la mía.'], ['Fresita', 'love', 'Eres tan cursi... y me encanta.']]],
        ['noche', 'suspenso', 'Detrás de un arbusto, unos ojos los observaban.', [['Doña Manzana', 'sly', 'Así que aquí estaba mi pequeña. Esto no termina así.'], ['Bruno Banana', 'scared', '¡Es tu madre! ¡Corre, Fresita!']]],
        ['calle', 'accion', '', [['Fresita', 'scared', '¡No mires atrás, solo corre!'], ['Bruno Banana', 'shock', '¡Me resbalé con mi propia cáscara!'], ['Doña Manzana', 'angry', '¡Los voy a encontrar!']]],
      ]],
    ],
  },
  {
    title: 'Las Sandías Millonarias', cat: 'millonarias', fruit: 'sandia', color: '#2fb56a',
    desc: 'La herencia más jugosa del reino frutal. Todos quieren su parte.',
    tags: ['herencia', 'dinero', 'mansión'],
    chars: [['Doña Sandía', 'sandia', 'corona', 'Millonaria dramática', 0.8, 0.9], ['Pera Mayordomo', 'pera', 'bigote', 'Leal... o eso parece', 0.7, 0.95], ['Piña Sobrina', 'pina', 'gafas', 'Ambiciosa y encantadora', 1.3, 1.1]],
    eps: [
      ['El testamento', 'Se lee el testamento y nadie queda contento.', [
        ['mansion', 'drama', 'La mansión Sandía amaneció de luto.', [['Pera Mayordomo', 'sad', 'Con gran pesar anuncio la lectura del testamento.'], ['Piña Sobrina', 'sly', 'Tío abuelo era generoso. Seguro me dejó la mansión.'], ['Pera Mayordomo', 'shock', 'La herencia completa es para... ¡Doña Sandía!']]],
        ['mansion', 'drama', '', [['Doña Sandía', 'happy', 'Querida sobrina, qué cara tan jugosa de sorpresa.'], ['Piña Sobrina', 'angry', 'Esto es un robo. Voy a impugnarlo.'], ['Doña Sandía', 'sly', 'Hazlo. Pero antes revisa el sótano.']]],
        ['mansion', 'misterio', 'En el sótano, una caja fuerte vibraba.', [['Piña Sobrina', 'shock', '¿Por qué hay una foto mía aquí... con un bebé?'], ['Pera Mayordomo', 'scared', 'No debió abrirla, señorita. Ya no hay vuelta atrás.']]],
      ]],
      ['La caja fuerte', 'Un secreto de familia sale a la luz.', [
        ['mansion', 'suspenso', '', [['Piña Sobrina', 'shock', '¿Tengo un hermano gemelo?'], ['Doña Sandía', 'sad', 'Te separaron al nacer. Fue la peor decisión de mi vida.'], ['Pera Mayordomo', 'neutral', 'Yo lo sabía todo. Perdón por callar.']]],
        ['restaurante', 'comedia', 'Mientras tanto, en un restaurante elegante...', [['Piña Sobrina', 'angry', 'Camarero, sopa de frutas, pero que no tenga traidores.'], ['Pera Mayordomo', 'scared', 'Señorita, yo solo sirvo el té.']]],
        ['tribunal', 'drama', '', [['Doña Sandía', 'happy', 'Señor juez, mi familia por fin está completa.'], ['Piña Sobrina', 'love', 'Hermanito, ¡te perdono todo!']]],
      ]],
    ],
  },
  {
    title: 'Instituto Fruta Verde', cat: 'escolares', fruit: 'kiwi', color: '#7cc242',
    desc: 'Primer día de clases: popularidad, exámenes y un baile que lo cambia todo.',
    tags: ['colegio', 'amigos', 'comedia'],
    chars: [['Kiwi', 'kiwi', 'none', 'El nuevo, tímido pero ocurrente', 1.1, 1.05], ['Cereza', 'cereza', 'diadema', 'La más popular del instituto', 1.5, 1.15], ['Uva', 'uva', 'gafas', 'Genio nervioso', 1.2, 1.2]],
    eps: [
      ['Primer día', 'Kiwi llega al instituto y se mete en problemas.', [
        ['colegio', 'comedia', 'El timbre sonó y los pasillos se llenaron de frutas.', [['Kiwi', 'scared', '¿Alguien sabe dónde queda el salón 3B?'], ['Cereza', 'sly', 'Tú debes ser el nuevo. Siéntate conmigo en el almuerzo... si te atreves.'], ['Uva', 'shock', '¡No lo hagas! La última fruta que se sentó con ella terminó en ensalada!']]],
        ['colegio', 'comedia', '', [['Kiwi', 'neutral', 'Profesor, creo que mi mochila se llevó mi tarea.'], ['Uva', 'happy', 'Puedo ayudarte con matemáticas. Soy muy bueno... y muy nervioso.'], ['Kiwi', 'happy', 'Trato hecho, Uva.']]],
        ['restaurante', 'tranquila', 'Al mediodía, el comedor estaba en silencio.', [['Cereza', 'love', 'Kiwi, ¿vienes al baile del viernes conmigo?'], ['Uva', 'shock', 'Oh no... esto va a terminar en drama.']]],
      ]],
      ['El baile del viernes', 'Un baile, un secreto y una pista de baile resbalosa.', [
        ['fiesta', 'comedia', '', [['Cereza', 'happy', '¡Esta noche el baile es mío!'], ['Kiwi', 'scared', 'Es que... yo bailo como una papa.'], ['Uva', 'happy', 'Tranquilo, yo hice un tutorial en mi cabeza.']]],
        ['fiesta', 'accion', 'Y entonces, el piso se llenó de jugo.', [['Kiwi', 'shock', '¡Mis pies se van solos!'], ['Cereza', 'shock', '¡Está deslizándose por toda la pista!'], ['Uva', 'happy', '¡Es el mejor baile que he visto en mi vida!']]],
        ['fiesta', 'romance', '', [['Cereza', 'love', 'Fuiste lo más divertido de la noche, Kiwi.'], ['Kiwi', 'love', 'Gracias... creo que acabo de ganar el baile.']]],
      ]],
    ],
  },
  {
    title: 'La Mafia del Mercado', cat: 'mafias', fruit: 'coco', color: '#8a5a3c',
    desc: 'Don Coco manda en el mercado, hasta que alguien roba su receta secreta.',
    tags: ['mafia', 'misterio', 'comedia'],
    chars: [['Don Coco', 'coco', 'gafas', 'Capo respetado y gruñón', 0.6, 0.85], ['Mango Matón', 'mango', 'cicatriz', 'Brazo derecho, leal pero torpe', 0.8, 1], ['Limón Soplón', 'limon', 'sombrero', 'Informante con mala suerte', 1.4, 1.25]],
    eps: [
      ['La receta desaparece', 'Alguien se llevó el guacamole secreto de Don Coco.', [
        ['restaurante', 'suspenso', 'En la trastienda del mercado, Don Coco golpeó la mesa.', [['Don Coco', 'angry', '¡Mi receta secreta ha desaparecido!'], ['Mango Matón', 'scared', 'Jefe, yo solo me comí una cucharada... ¡de pura casualidad!'], ['Don Coco', 'angry', 'Encuentren al ladrón antes del amanecer.']]],
        ['calle', 'misterio', '', [['Limón Soplón', 'scared', 'Yo no vi nada, jefe. Bueno, vi una sombra verde.'], ['Mango Matón', 'sly', 'Una sombra verde... aguacates.'], ['Limón Soplón', 'shock', '¡Los Aguacates! ¡Siempre fueron muy sospechosos!']]],
        ['noche', 'accion', 'A medianoche, la mafia salió a investigar.', [['Don Coco', 'sly', 'Hoy se acaba la paz en el mercado.']]],
      ]],
    ],
  },
  {
    title: 'La Casa Embrujada de la Calle Durazno', cat: 'terror', fruit: 'durazno', color: '#ffb38a',
    desc: 'Tres amigos pasan la noche en una casa donde se oyen risitas... de limón.',
    tags: ['fantasmas', 'susto', 'amigos'],
    chars: [['Durazno', 'durazno', 'none', 'Valiente de boca para afuera', 1.2, 1.1], ['Pera', 'pera', 'lazo', 'Miedosa y curiosa', 1.5, 1.2], ['Fantasma Limón', 'limon', 'sombrero', 'Fantasma tímido y bromista', 0.6, 0.8]],
    eps: [
      ['Se oyen risitas', 'Durazno y Pera entran a la casa. Algo ríe en el ático.', [
        ['embrujada', 'misterio', 'La puerta rechinó sola.', [['Durazno', 'sly', 'No tengo miedo. Ni un poquito. Nada.'], ['Pera', 'scared', 'Durazno, estás agarrando mi mano con mucha fuerza.'], ['Durazno', 'scared', 'Es para darte seguridad a ti.']]],
        ['embrujada', 'suspenso', '', [['Fantasma Limón', 'sly', 'Buuuu... ¿quién se atreve a entrar a mi casa?'], ['Pera', 'shock', '¡Un fantasma con sombrero!'], ['Durazno', 'scared', '¡Yo me voy a vivir a otro país!']]],
        ['embrujada', 'comedia', 'Y entonces el fantasma estornudó.', [['Fantasma Limón', 'sad', 'Perdón... es que soy alérgico al polvo. Llevo cien años aquí solo.'], ['Pera', 'happy', 'Ay, pobrecito. ¿Quieres jugar a las cartas?']]],
      ]],
    ],
  },
];

export function seedIfEmpty() {
  if (get('SELECT COUNT(*) n FROM users').n > 0) return;
  let pw = process.env.ADMIN_PASSWORD;
  if (!pw) {
    pw = crypto.randomBytes(9).toString('base64url');
    const f = path.join(process.cwd(), 'data', 'admin-password.txt');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, `usuario: frutinovelas\ncontraseña: ${pw}\n`, { mode: 0o600 });
    console.log(`[seed] Cuenta oficial "frutinovelas" creada. Contraseña guardada en ${f}`);
  }
  const t = now();
  const info = run(`INSERT INTO users(username,email,pass_hash,display_name,bio,avatar_fruit,role,created_at)
    VALUES('frutinovelas', ?, ?, 'Frutinovelas Oficial', 'Las primeras historias de la casa. ¡Ahora te toca a ti!', 'fresa', 'admin', ?)`,
    process.env.ADMIN_EMAIL || 'admin@frutinovelas.local', hashPassword(pw), t);
  const owner = get('SELECT * FROM users WHERE id=?', info.lastInsertRowid);
  for (const s of S) {
    const id = createSeries(owner, {
      title: s.title, description: s.desc, category: s.cat, tags: s.tags, cover_fruit: s.fruit, cover_color: s.color,
      characters: s.chars.map(([name, fruit, accessory, personality, pitch, rate]) => ({ name, fruit, accessory, personality, pitch, rate })),
    });
    const series = seriesById(id);
    let season = 1;
    for (const [title, synopsis, scenes] of s.eps) {
      const epId = createEpisode(series, {
        title, synopsis, season,
        scenes: scenes.map(([setting, music, narration, lines]) => ({ setting, music, narration, lines: lines.map(([who, emotion, text]) => ({ who, emotion, text })) })),
      });
      publishEpisode(seriesById(id), get('SELECT * FROM episodes WHERE id=?', epId), owner);
    }
    void charsOf; void season;
  }
  console.log(`[seed] ${S.length} series de ejemplo publicadas.`);
}
