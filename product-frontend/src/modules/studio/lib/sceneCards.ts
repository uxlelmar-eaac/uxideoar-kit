/**
 * Generated scenes that need no AI: a text or quote card and a colour or
 * gradient background. They are painted on a canvas at the video size and
 * stored as a PNG in the library, so the render treats them like any photo.
 */

export type SceneFill = 'solid' | 'vertical' | 'diagonal';

export interface SceneBackground {
  from: string;
  to: string;
  fill: SceneFill;
}

export type SceneCardSpec =
  | { kind: 'text'; text: string; author: string; textColor: string; background: SceneBackground }
  | { kind: 'color'; background: SceneBackground };

export const SCENE_CARD_TEXT_MAX = 220;

type Measure = (text: string) => number;

/** Greedy word wrap; a word longer than the line still gets its own line. */
export function wrapLines(text: string, maxWidth: number, measure: Measure): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\n+/)) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && measure(candidate) > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

/** Font size that keeps the card readable: big for a short quote, smaller for a long one. */
export function cardFontSize(width: number, height: number, length: number): number {
  const base = Math.min(width, height) / (length > 120 ? 14 : length > 60 ? 11 : 8);
  return Math.round(base);
}

function paintBackground(
  ctx: CanvasRenderingContext2D,
  background: SceneBackground,
  width: number,
  height: number,
): void {
  if (background.fill === 'solid') {
    ctx.fillStyle = background.from;
  } else {
    const gradient =
      background.fill === 'vertical'
        ? ctx.createLinearGradient(0, 0, 0, height)
        : ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, background.from);
    gradient.addColorStop(1, background.to);
    ctx.fillStyle = gradient;
  }
  ctx.fillRect(0, 0, width, height);
}

/** Paints one card; pure canvas calls so the layout can be tested with a fake context. */
export function paintSceneCard(
  ctx: CanvasRenderingContext2D,
  spec: SceneCardSpec,
  width: number,
  height: number,
): void {
  paintBackground(ctx, spec.background, width, height);
  if (spec.kind !== 'text') return;
  const text = spec.text.trim().slice(0, SCENE_CARD_TEXT_MAX);
  const size = cardFontSize(width, height, text.length);
  ctx.font = `700 ${size}px "DejaVu Sans", Arial, sans-serif`;
  ctx.fillStyle = spec.textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lines = wrapLines(text, width * 0.8, line => ctx.measureText(line).width);
  const lineHeight = size * 1.25;
  const author = spec.author.trim();
  const blockHeight = lines.length * lineHeight + (author ? lineHeight : 0);
  let y = (height - blockHeight) / 2 + lineHeight / 2;
  for (const line of lines) {
    ctx.fillText(line, width / 2, y);
    y += lineHeight;
  }
  if (author) {
    ctx.font = `400 ${Math.round(size * 0.55)}px "DejaVu Sans", Arial, sans-serif`;
    ctx.fillText(`— ${author}`, width / 2, y + lineHeight * 0.2);
  }
}

/** PNG file of the card at the video size, ready for the library upload. */
export async function sceneCardFile(spec: SceneCardSpec, width: number, height: number): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Tu navegador no puede dibujar la escena.');
  paintSceneCard(ctx, spec, width, height);
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('No se pudo crear la imagen de la escena.');
  const name = spec.kind === 'text' ? 'tarjeta-de-texto.png' : 'fondo-de-color.png';
  return new File([blob], name, { type: 'image/png' });
}

/** Library clips (MP4/WebM) a scene can use as a moving background. */
export const isClipAsset = (asset: { kind?: string; mimeType?: string }): boolean =>
  asset.kind === 'VIDEO' || asset.mimeType?.startsWith('video/') === true;
