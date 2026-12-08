/**
 * Renders one clip per template into ./samples (plus a contact sheet of
 * frames) to eyeball changes: `pnpm sample [landscape|portrait]`.
 */
import { spawnSync } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parsePayload } from '../src/payload.ts';
import { ffmpegPath, renderClip } from '../src/render.ts';
import { TEMPLATES } from '../src/templates/index.ts';

const portrait = process.argv[2] === 'portrait';
const [width, height] = portrait ? [720, 1280] : [1280, 720];
const out = join(process.cwd(), 'samples');
await mkdir(out, { recursive: true });

const voice = join(out, 'voice.wav');
spawnSync(ffmpegPath(), [
  '-y', '-loglevel', 'error', '-f', 'lavfi',
  '-i', 'sine=frequency=180:duration=5,volume=enable=1:volume=0.8',
  '-af', "volume='0.15+0.85*abs(sin(2*PI*3.1*t))*gt(sin(2*PI*0.45*t),-0.6)':eval=frame",
  '-ar', '16000', '-ac', '1', voice,
]);
const audio = { data: (await readFile(voice)).toString('base64'), mimeType: 'audio/wav', seconds: 5 };

const cases: Array<[string, Record<string, unknown>]> = [
  ['motion-title', { task: 'motion-graphics', spec: { layout: 'title' }, text: 'Así funciona la fotosíntesis. La planta convierte luz en energía.' }],
  ['motion-bullets', { task: 'motion-graphics', spec: { layout: 'bullets', headline: 'Lo que necesitas', bullets: ['Harina de trigo', 'Agua tibia', 'Sal y levadura'] }, text: '' }],
  ['motion-stat', { task: 'motion-graphics', spec: { layout: 'stat', stat: { value: '73%', label: 'de los jóvenes ve video a diario' } }, text: '' }],
  ['motion-quote', { task: 'motion-graphics', spec: { layout: 'quote', headline: 'La imaginación es más importante que el conocimiento' }, text: '' }],
  ['whiteboard', { task: 'whiteboard', spec: { headline: 'Una idea cambia todo', icons: ['lightbulb', 'gear', 'rocket'] }, text: '' }],
  ['diagram-bars', { task: 'diagram', spec: { chart: 'bars', title: 'Ventas por trimestre', labels: ['T1', 'T2', 'T3', 'T4'], values: [12, 19, 15, 28] }, text: '' }],
  ['diagram-flow', { task: 'diagram', spec: { chart: 'flow', title: 'Cómo se hace', steps: ['Investigar', 'Escribir', 'Grabar', 'Publicar'] }, text: '' }],
  ['diagram-pie', { task: 'diagram', spec: { chart: 'pie', labels: ['Móvil', 'Escritorio', 'Tableta'], values: [62, 30, 8] }, text: 'Dónde ven video' }],
  ['diagram-timeline', { task: 'diagram', spec: { chart: 'timeline', steps: ['Primer vuelo', 'Luna', 'Marte'], values: [1903, 1969, 2030] }, text: 'Historia del vuelo' }],
  ['diagram-formula', { task: 'diagram', spec: { chart: 'formula', formula: 'E = m · c²' }, text: 'La ecuación más famosa' }],
  ['cartoon-wave', { task: 'cartoon', spec: { character: 'kid', action: 'wave', setting: 'park', speech: '¡Hola! Hoy aprendemos algo nuevo.', props: ['star', 'book'] }, text: '', audio }],
  ['cartoon-robot', { task: 'cartoon', spec: { character: 'robot', action: 'point', setting: 'office', mood: 'thinking' }, text: '', audio }],
  ['cartoon-cat-walk', { task: 'cartoon', spec: { character: 'cat', action: 'walk', setting: 'room' }, text: '', audio }],
  ['cartoon-blob-jump', { task: 'cartoon', spec: { character: 'blob', action: 'jump', setting: 'space', mood: 'surprised' }, text: '', audio }],
  ['avatar-2d', { task: 'avatar-2d', spec: { character: 'robot' }, text: 'Buenas noches, estas son las noticias de hoy.', audio }],
];

const only = process.argv[3];
for (const [name, body] of cases) {
  if (only && !name.includes(only)) continue;
  const payload = parsePayload({ width, height, seconds: 4, framesPerSecond: 30, visualStyleId: null, ...body });
  const file = join(out, `${name}.mp4`);
  const started = Date.now();
  await renderClip(payload, TEMPLATES[payload.task], file);
  spawnSync(ffmpegPath(), ['-y', '-loglevel', 'error', '-i', file, '-vf', 'select=eq(n\\,6)+eq(n\\,30)+eq(n\\,110),scale=480:-1,tile=3x1', '-frames:v', '1', join(out, `${name}.png`)]);
  console.log(`${name}: ${Date.now() - started} ms`);
}
