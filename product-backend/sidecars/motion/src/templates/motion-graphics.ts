/**
 * Motion graphics: title card, bullets, big stat, quote and lower third.
 * Words and items land one after the other (kinetic type) and the
 * background keeps drifting, so the clip never freezes on a still.
 */
import type { SKRSContext2D } from '@napi-rs/canvas';
import {
  clamp,
  drawBackdrop,
  drawCover,
  easeOutBack,
  easeOutCubic,
  fitText,
  font,
  lerp,
  loadPicture,
  phase,
  roundRect,
  stagger,
} from '../draw/kit.ts';
import { drawIcon } from '../draw/icons.ts';
import { firstSentence, specChoice, specText, specTexts } from '../payload.ts';
import type { FrameContext, Template } from '../render.ts';
import type { Palette } from '../theme.ts';

const LAYOUTS = ['title', 'bullets', 'stat', 'quote', 'lower-third'] as const;

/** Splits "45 %" or "$1.2M" into a number to count up to and its prefix and suffix. */
export const parseStat = (value: string): { prefix: string; number: number | null; decimals: number; suffix: string } => {
  const match = /^(\D*?)(\d+(?:[.,]\d+)?)(.*)$/u.exec(value.trim());
  if (!match) return { prefix: '', number: null, decimals: 0, suffix: value };
  const digits = match[2].replace(',', '.');
  return {
    prefix: match[1],
    number: Number(digits),
    decimals: digits.includes('.') ? digits.split('.')[1].length : 0,
    suffix: match[3],
  };
};

const kineticLines = (
  ctx: SKRSContext2D,
  lines: string[],
  x: number,
  y: number,
  lineHeight: number,
  t: number,
  start: number,
  align: 'left' | 'center',
  colour: string,
): void => {
  const words = lines.flatMap((line, row) => line.split(' ').map((word) => ({ word, row })));
  const starts = stagger(words.length, start, 1.1, 99);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  let wordIndex = 0;
  lines.forEach((line, row) => {
    const lineWidth = ctx.measureText(line).width;
    let cursor = align === 'center' ? x - lineWidth / 2 : x;
    for (const word of line.split(' ')) {
      const p = easeOutBack(phase(t, starts[wordIndex] ?? start, 0.45));
      ctx.globalAlpha = clamp(p * 1.4);
      ctx.fillStyle = colour;
      ctx.fillText(word, cursor, y + row * lineHeight + (1 - p) * lineHeight * 0.5);
      cursor += ctx.measureText(`${word} `).width;
      wordIndex += 1;
    }
  });
  ctx.globalAlpha = 1;
};

const accentBar = (ctx: SKRSContext2D, palette: Palette, x: number, y: number, w: number, h: number, p: number): void => {
  ctx.fillStyle = palette.accent;
  roundRect(ctx, x, y, w * easeOutCubic(p), h, h / 2);
  ctx.fill();
};

/**
 * The render lays the brand logo on the top-right corner (14 % of the width
 * plus a 3 % margin by default), so a title at the top stops short of it.
 */
const LOGO_CORNER_SHARE = 0.18;
export const topTitleMaxWidth = (width: number, margin: number): number =>
  Math.min(width - margin * 2, width * (1 - LOGO_CORNER_SHARE) - margin);

export const motionGraphicsTemplate: Template = async ({ payload, palette }) => {
  const layout = specChoice(payload.spec, 'layout', LAYOUTS, 'title');
  const image = await loadPicture(payload.image);
  const headline = specText(payload.spec, 'headline', 90) ?? firstSentence(payload.text);
  const accent = specText(payload.spec, 'accent', 7);
  const theme: Palette = accent && /^#[0-9a-f]{6}$/iu.test(accent) ? { ...palette, accent } : palette;
  const bullets = specTexts(payload.spec, 'bullets', 5, 80);
  const statRaw = payload.spec.stat as Record<string, unknown> | undefined;
  const statValue = typeof statRaw?.value === 'string' ? statRaw.value.slice(0, 16) : '';
  const statLabel = typeof statRaw?.label === 'string' ? statRaw.label.slice(0, 60) : headline;

  return ({ ctx, width, height, t, duration }: FrameContext) => {
    const unit = Math.min(width, height);
    const margin = unit * 0.09;
    const usable = width - margin * 2;
    if (layout === 'lower-third') {
      if (image) drawCover(ctx, image, 0, 0, width, height, 1.03 + 0.08 * (t / duration));
      else drawBackdrop(ctx, theme, width, height, t, duration);
      const barH = unit * 0.2;
      const barY = height - barH - margin;
      const slide = easeOutCubic(phase(t, 0.2, 0.6));
      ctx.globalAlpha = 0.88;
      ctx.fillStyle = theme.background;
      roundRect(ctx, lerp(-usable, margin, slide), barY, usable, barH, unit * 0.02);
      ctx.fill();
      ctx.globalAlpha = 1;
      accentBar(ctx, theme, margin, barY - unit * 0.02, unit * 0.25, unit * 0.012, phase(t, 0.5, 0.5));
      const fitted = fitText(ctx, headline, { maxWidth: usable * 0.9, maxLines: 2, maxSize: unit * 0.07, minSize: unit * 0.035, weight: 800, family: theme.displayFont });
      ctx.font = font(800, fitted.size, theme.displayFont);
      const textY = barY + barH / 2 - ((fitted.lines.length - 1) * fitted.lineHeight) / 2 + fitted.size * 0.35;
      kineticLines(ctx, fitted.lines, margin + usable * 0.05, textY, fitted.lineHeight, t, 0.55, 'left', theme.ink);
      return;
    }

    drawBackdrop(ctx, theme, width, height, t, duration, image, layout === 'title' ? 0.55 : 0.78);

    if (layout === 'stat') {
      const stat = parseStat(statValue || '0');
      const count = easeOutCubic(phase(t, 0.2, Math.min(1.6, duration * 0.5)));
      const shown = stat.number === null ? statValue : `${stat.prefix}${(stat.number * count).toFixed(stat.decimals)}${stat.suffix}`;
      const cx = width / 2;
      const cy = height * 0.44;
      const radius = unit * 0.28;
      ctx.lineWidth = unit * 0.025;
      ctx.strokeStyle = theme.backgroundAlt;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = theme.accent;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * count * 0.999);
      ctx.stroke();
      const fitted = fitText(ctx, shown, { maxWidth: radius * 1.6, maxLines: 1, maxSize: unit * 0.18, minSize: unit * 0.06, weight: 900, family: theme.displayFont });
      ctx.font = font(900, fitted.size, theme.displayFont);
      ctx.fillStyle = theme.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(shown, cx, cy);
      const label = fitText(ctx, statLabel, { maxWidth: usable, maxLines: 2, maxSize: unit * 0.055, minSize: unit * 0.03, weight: 600, family: theme.font });
      ctx.font = font(600, label.size, theme.font);
      ctx.textBaseline = 'alphabetic';
      kineticLines(ctx, label.lines, cx, cy + radius + unit * 0.12, label.lineHeight, t, 0.8, 'center', theme.inkSoft);
      return;
    }

    if (layout === 'bullets' && bullets.length > 0) {
      const title = fitText(ctx, headline, { maxWidth: topTitleMaxWidth(width, margin), maxLines: 2, maxSize: unit * 0.075, minSize: unit * 0.04, weight: 800, family: theme.displayFont });
      ctx.font = font(800, title.size, theme.displayFont);
      kineticLines(ctx, title.lines, margin, margin + title.size, title.lineHeight, t, 0.1, 'left', theme.ink);
      const below = margin + title.lineHeight * title.lines.length + unit * 0.08;
      const rowH = Math.min(unit * 0.16, (height - below - margin) / bullets.length);
      const top = Math.max(below, (height - rowH * bullets.length) / 2);
      const starts = stagger(bullets.length, 0.6, 2.2, duration);
      bullets.forEach((item, index) => {
        const p = easeOutCubic(phase(t, starts[index], 0.5));
        const y = top + index * rowH;
        ctx.globalAlpha = p;
        const x = lerp(margin + unit * 0.1, margin, p);
        ctx.fillStyle = theme.backgroundAlt;
        roundRect(ctx, x, y, usable, rowH * 0.8, rowH * 0.2);
        ctx.fill();
        drawIcon(ctx, 'check', x + rowH * 0.42, y + rowH * 0.4, rowH * 0.5, theme.accent, phase(t, starts[index] + 0.2, 0.4));
        const fitted = fitText(ctx, item, { maxWidth: usable - rowH * 1.1, maxLines: 2, maxSize: rowH * 0.4, minSize: rowH * 0.2, weight: 600, family: theme.font });
        ctx.font = font(600, fitted.size, theme.font);
        ctx.fillStyle = theme.ink;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        fitted.lines.forEach((line, row) => {
          ctx.fillText(line, x + rowH * 0.85, y + rowH * 0.4 + (row - (fitted.lines.length - 1) / 2) * fitted.lineHeight);
        });
        ctx.globalAlpha = 1;
      });
      return;
    }

    const isQuote = layout === 'quote';
    const fitted = fitText(ctx, headline, {
      maxWidth: usable * (isQuote ? 0.86 : 1),
      maxLines: 4,
      maxSize: unit * (isQuote ? 0.09 : 0.12),
      minSize: unit * 0.04,
      weight: isQuote ? 600 : 900,
      family: theme.displayFont,
    });
    const blockH = fitted.lineHeight * fitted.lines.length;
    const top = height / 2 - blockH / 2 + fitted.size * 0.85;
    if (isQuote) {
      ctx.font = font(900, unit * 0.3, theme.displayFont);
      ctx.fillStyle = theme.accent;
      ctx.globalAlpha = 0.35 * easeOutCubic(phase(t, 0, 0.6));
      ctx.textAlign = 'left';
      ctx.fillText('“', margin * 0.6, top - fitted.size * 0.4 + unit * 0.12);
      ctx.globalAlpha = 1;
    } else {
      accentBar(ctx, theme, width / 2 - unit * 0.15, top - fitted.size * 1.5, unit * 0.3, unit * 0.014, phase(t, 0.05, 0.6));
    }
    ctx.font = font(isQuote ? 600 : 900, fitted.size, theme.displayFont);
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = unit * 0.02;
    kineticLines(ctx, fitted.lines, width / 2, top, fitted.lineHeight, t, 0.15, 'center', theme.ink);
    ctx.shadowBlur = 0;
    const rest = payload.text.slice(headline.replace(/…$/u, '').length).trim();
    if (!isQuote && rest) {
      const sub = fitText(ctx, rest, { maxWidth: usable * 0.9, maxLines: 2, maxSize: unit * 0.045, minSize: unit * 0.028, weight: 400, family: theme.font });
      ctx.font = font(400, sub.size, theme.font);
      ctx.globalAlpha = easeOutCubic(phase(t, 1.2, 0.6));
      ctx.fillStyle = theme.inkSoft;
      ctx.textAlign = 'center';
      sub.lines.forEach((line, row) => ctx.fillText(line, width / 2, top + blockH + unit * 0.04 + row * sub.lineHeight));
      ctx.globalAlpha = 1;
    }
  };
};
