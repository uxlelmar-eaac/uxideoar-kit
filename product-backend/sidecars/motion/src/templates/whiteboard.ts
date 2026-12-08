/**
 * Whiteboard: the headline is written letter by letter with a marker that
 * follows the pen, then each icon is drawn stroke by stroke and the key line
 * gets underlined. Timing scales with the scene so the board is finished a
 * little before the cut.
 */
import type { SKRSContext2D } from '@napi-rs/canvas';
import { drawIcon, ICON_PATHS } from '../draw/icons.ts';
import { easeInOutSine, easeOutCubic, fitText, font, phase, strokeReveal } from '../draw/kit.ts';
import { firstSentence, specText, specTexts } from '../payload.ts';
import type { FrameContext, Template } from '../render.ts';

const INK = ['#1f2937', '#1d4ed8', '#b91c1c', '#047857'];

const drawMarker = (ctx: SKRSContext2D, x: number, y: number, size: number, t: number): void => {
  const wobble = Math.sin(t * 18) * size * 0.04;
  ctx.save();
  ctx.translate(x + wobble, y);
  ctx.rotate(-0.6);
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(size * 0.12, -size * 0.18);
  ctx.lineTo(-size * 0.12, -size * 0.18);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e11d48';
  ctx.fillRect(-size * 0.14, -size * 0.9, size * 0.28, size * 0.72);
  ctx.fillStyle = '#f9fafb';
  ctx.fillRect(-size * 0.14, -size * 0.62, size * 0.28, size * 0.12);
  ctx.restore();
};

const drawBoard = (ctx: SKRSContext2D, width: number, height: number, paper: string): void => {
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = 'rgba(15,23,42,0.05)';
  ctx.lineWidth = 1;
  const step = Math.min(width, height) / 18;
  for (let x = step; x < width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = step; y < height; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
};

/** Icons named in the spec, else a sensible pair picked from the words of the scene. */
const iconsFor = (requested: string[], text: string): string[] => {
  const known = requested.filter((name) => name in ICON_PATHS);
  if (known.length > 0) return known.slice(0, 4);
  const lower = text.toLowerCase();
  const hints: Array<[RegExp, string]> = [
    [/idea|pens|crea/u, 'lightbulb'],
    [/dinero|precio|cost|pago|\$/u, 'money'],
    [/tiempo|hora|minut|rápid/u, 'clock'],
    [/mundo|país|global/u, 'globe'],
    [/dato|cifra|crec|gráf|%/u, 'chart'],
    [/persona|gente|equipo|usuario/u, 'person'],
    [/proceso|sistema|funciona/u, 'gear'],
    [/libro|aprend|estudi/u, 'book'],
    [/lanz|empez|inici/u, 'rocket'],
    [/amor|salud|corazón/u, 'heart'],
  ];
  const found = hints.filter(([pattern]) => pattern.test(lower)).map(([, name]) => name);
  return (found.length > 0 ? found : ['lightbulb', 'arrow', 'check']).slice(0, 3);
};

export const whiteboardTemplate: Template = async ({ payload, palette }) => {
  const headline = specText(payload.spec, 'headline', 90) ?? firstSentence(payload.text);
  const handwriting = payload.spec.handwriting !== false;
  const icons = iconsFor(specTexts(payload.spec, 'icons', 4, 20), payload.text);

  return ({ ctx, width, height, t, duration }: FrameContext) => {
    const unit = Math.min(width, height);
    const margin = unit * 0.09;
    drawBoard(ctx, width, height, palette.paper);
    const writeEnd = Math.min(duration * 0.45, 0.4 + headline.length * 0.045);
    const fitted = fitText(ctx, headline, { maxWidth: width - margin * 2, maxLines: 3, maxSize: unit * 0.12, minSize: unit * 0.05, weight: 700, family: palette.handFont });
    ctx.font = font(700, fitted.size, palette.handFont);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = INK[0];
    const portrait = height > width;
    const textTop = portrait ? height * 0.2 : margin + fitted.size;
    const totalChars = fitted.lines.reduce((sum, line) => sum + line.length, 0);
    const shownChars = handwriting ? Math.floor(totalChars * phase(t, 0.3, writeEnd - 0.3)) : totalChars;
    ctx.globalAlpha = handwriting ? 1 : easeOutCubic(phase(t, 0.2, 0.8));
    let remaining = shownChars;
    let pen: { x: number; y: number } | null = null;
    fitted.lines.forEach((line, row) => {
      const lineWidth = ctx.measureText(line).width;
      const x = (width - lineWidth) / 2;
      const y = textTop + row * fitted.lineHeight;
      const part = line.slice(0, Math.max(0, remaining));
      remaining -= line.length;
      if (part) ctx.fillText(part, x, y);
      if (part.length > 0 && part.length < line.length) pen = { x: x + ctx.measureText(part).width, y };
    });
    ctx.globalAlpha = 1;

    const underlineP = phase(t, writeEnd, 0.5);
    if (underlineP > 0) {
      const lastLine = fitted.lines[fitted.lines.length - 1] ?? '';
      const lineWidth = ctx.measureText(lastLine).width;
      const y = textTop + (fitted.lines.length - 1) * fitted.lineHeight + fitted.size * 0.25;
      ctx.strokeStyle = INK[2];
      ctx.lineWidth = unit * 0.008;
      ctx.lineCap = 'round';
      strokeReveal(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo((width - lineWidth) / 2, y);
          ctx.quadraticCurveTo(width / 2, y + unit * 0.025, (width + lineWidth) / 2, y - unit * 0.005);
        },
        underlineP,
        width,
      );
    }

    const iconStart = writeEnd + 0.3;
    const iconWindow = Math.max(0.6, duration * 0.85 - iconStart);
    const slot = iconWindow / icons.length;
    const iconSize = Math.min(unit * 0.26, (width - margin * 2) / (icons.length * 1.25));
    const rowY = portrait ? height * 0.58 : textTop + fitted.lineHeight * fitted.lines.length + (height - textTop - fitted.lineHeight * fitted.lines.length) / 2;
    icons.forEach((name, index) => {
      const p = phase(t, iconStart + index * slot, slot * 0.9);
      const cx = width / 2 + (index - (icons.length - 1) / 2) * iconSize * 1.25;
      drawIcon(ctx, name, cx, rowY, iconSize, INK[(index + 1) % INK.length], easeInOutSine(p));
      if (p > 0 && p < 1) pen = { x: cx + iconSize * (p - 0.5) * 0.8, y: rowY + Math.sin(p * Math.PI * 6) * iconSize * 0.25 };
      if (index < icons.length - 1 && p >= 1) {
        const arrowP = phase(t, iconStart + (index + 1) * slot - slot * 0.15, slot * 0.3);
        drawIcon(ctx, 'arrow', cx + iconSize * 0.625, rowY, iconSize * 0.35, INK[0], arrowP);
      }
    });

    if (pen) {
      const { x, y } = pen as { x: number; y: number };
      drawMarker(ctx, x, y, unit * 0.16, t);
    } else if (t > 0.3) {
      drawMarker(ctx, width - margin, height - margin * 0.5, unit * 0.16, 0);
    }
  };
};
