/**
 * Structure charts of the diagram kind: process flow, timeline and formula.
 */
import type { SKRSContext2D } from '@napi-rs/canvas';
import { easeOutBack, easeOutCubic, fitText, font, phase, roundRect, stagger, strokeReveal } from '../draw/kit.ts';
import type { Palette } from '../theme.ts';
import type { ChartArea, DiagramData } from './diagram-charts.ts';

const boxText = (ctx: SKRSContext2D, text: string, cx: number, cy: number, maxWidth: number, maxSize: number, palette: Palette): void => {
  const fitted = fitText(ctx, text, { maxWidth, maxLines: 3, maxSize, minSize: maxSize * 0.5, weight: 700, family: palette.font });
  ctx.font = font(700, fitted.size, palette.font);
  ctx.fillStyle = palette.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  fitted.lines.forEach((line, row) => ctx.fillText(line, cx, cy + (row - (fitted.lines.length - 1) / 2) * fitted.lineHeight));
};

const arrow = (ctx: SKRSContext2D, x1: number, y1: number, x2: number, y2: number, p: number, colour: string, width: number): void => {
  if (p <= 0) return;
  const x = x1 + (x2 - x1) * p;
  const y = y1 + (y2 - y1) * p;
  ctx.strokeStyle = colour;
  ctx.fillStyle = colour;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x, y);
  ctx.stroke();
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const head = width * 3.2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - head * Math.cos(angle - 0.5), y - head * Math.sin(angle - 0.5));
  ctx.lineTo(x - head * Math.cos(angle + 0.5), y - head * Math.sin(angle + 0.5));
  ctx.closePath();
  ctx.fill();
};

export const drawFlow = (ctx: SKRSContext2D, data: DiagramData, area: ChartArea, palette: Palette, t: number, duration: number): void => {
  const steps = data.steps.length > 0 ? data.steps : data.labels.length > 0 ? data.labels : ['Inicio', 'Proceso', 'Resultado'];
  const vertical = area.h > area.w * 1.1;
  const count = steps.length;
  const slot = (vertical ? area.h : area.w) / count;
  const boxW = vertical ? area.w * 0.7 : slot * 0.72;
  const boxH = vertical ? slot * 0.6 : Math.min(area.h * 0.45, boxW * 0.8);
  const starts = stagger(count, 0.2, 2.2, duration);
  const thickness = Math.max(3, Math.min(area.w, area.h) * 0.008);
  steps.forEach((step, index) => {
    const cx = vertical ? area.x + area.w / 2 : area.x + slot * (index + 0.5);
    const cy = vertical ? area.y + slot * (index + 0.5) : area.y + area.h / 2;
    const p = easeOutBack(phase(t, starts[index], 0.5));
    if (p <= 0) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(p, p);
    ctx.fillStyle = palette.series[index % palette.series.length];
    ctx.globalAlpha = 0.22;
    roundRect(ctx, -boxW / 2, -boxH / 2, boxW, boxH, boxH * 0.18);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = palette.series[index % palette.series.length];
    ctx.lineWidth = thickness;
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = Math.min(1, p);
    boxText(ctx, step, cx, cy, boxW * 0.86, Math.min(boxH * 0.3, slot * 0.16), palette);
    ctx.globalAlpha = 1;
    if (index < count - 1) {
      const arrowP = easeOutCubic(phase(t, starts[index] + 0.35, Math.max(0.2, (starts[index + 1] ?? starts[index]) - starts[index])));
      if (vertical) arrow(ctx, cx, cy + boxH / 2 + thickness * 2, cx, cy + slot - boxH / 2 - thickness * 2, arrowP, palette.inkSoft, thickness);
      else arrow(ctx, cx + boxW / 2 + thickness * 2, cy, cx + slot - boxW / 2 - thickness * 2, cy, arrowP, palette.inkSoft, thickness);
    }
  });
};

export const drawTimeline = (ctx: SKRSContext2D, data: DiagramData, area: ChartArea, palette: Palette, t: number, duration: number): void => {
  const marks = data.steps.length > 0 ? data.steps : data.labels.length > 0 ? data.labels : ['Antes', 'Ahora', 'Después'];
  const years = data.values;
  const y = area.y + area.h / 2;
  const thickness = Math.max(4, area.h * 0.012);
  ctx.strokeStyle = palette.inkSoft;
  ctx.lineWidth = thickness;
  ctx.lineCap = 'round';
  strokeReveal(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(area.x, y);
    ctx.lineTo(area.x + area.w, y);
  }, easeOutCubic(phase(t, 0.1, Math.min(1.5, duration * 0.4))), area.w);
  const gap = area.w / marks.length;
  const starts = stagger(marks.length, 0.4, 2, duration);
  marks.forEach((mark, index) => {
    const x = area.x + gap * (index + 0.5);
    const p = easeOutBack(phase(t, starts[index], 0.5));
    if (p <= 0) return;
    const up = index % 2 === 0;
    ctx.fillStyle = palette.series[index % palette.series.length];
    ctx.beginPath();
    ctx.arc(x, y, thickness * 2.6 * p, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = palette.series[index % palette.series.length];
    ctx.lineWidth = thickness * 0.6;
    const stem = area.h * 0.16 * Math.min(1, p);
    if (stem > thickness * 3) {
      ctx.beginPath();
      ctx.moveTo(x, y + (up ? -thickness * 3 : thickness * 3));
      ctx.lineTo(x, y + (up ? -stem : stem));
      ctx.stroke();
    }
    ctx.globalAlpha = Math.min(1, p);
    if (years[index] !== undefined) {
      ctx.font = font(900, area.h * 0.07, palette.displayFont);
      ctx.fillStyle = palette.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = up ? 'bottom' : 'top';
      ctx.fillText(String(years[index]), x, y + (up ? -stem - area.h * 0.12 : stem + area.h * 0.12));
    }
    boxText(ctx, mark, x, y + (up ? -stem - area.h * 0.06 : stem + area.h * 0.06), gap * 0.9, area.h * 0.05, palette);
    ctx.globalAlpha = 1;
  });
};

export const drawFormula = (ctx: SKRSContext2D, data: DiagramData, area: ChartArea, palette: Palette, t: number, duration: number): void => {
  const formula = data.formula ?? (data.steps[0] || data.title);
  const fitted = fitText(ctx, formula, { maxWidth: area.w * 0.9, maxLines: 2, maxSize: area.h * 0.2, minSize: area.h * 0.06, weight: 700, family: palette.monoFont });
  const typed = Math.ceil(formula.length * phase(t, 0.3, Math.min(2.2, duration * 0.5)));
  ctx.font = font(700, fitted.size, palette.monoFont);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = palette.ink;
  let remaining = typed;
  const blockH = fitted.lineHeight * fitted.lines.length;
  fitted.lines.forEach((line, row) => {
    const lineWidth = ctx.measureText(line).width;
    const part = line.slice(0, Math.max(0, remaining));
    remaining -= line.length + 1;
    const x = area.x + (area.w - lineWidth) / 2;
    const y = area.y + area.h / 2 - blockH / 2 + fitted.lineHeight * (row + 0.5);
    ctx.fillText(part, x, y);
    if (part.length > 0 && part.length < line.length && Math.floor(t * 3) % 2 === 0) {
      ctx.fillRect(x + ctx.measureText(part).width + 4, y - fitted.size * 0.45, fitted.size * 0.08, fitted.size * 0.9);
    }
  });
  const boxP = easeOutCubic(phase(t, 0.3 + Math.min(2.2, duration * 0.5), 0.6));
  if (boxP > 0) {
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = Math.max(3, area.h * 0.01);
    const w = area.w * 0.94;
    const h = blockH + area.h * 0.12;
    strokeReveal(ctx, () => roundRect(ctx, area.x + (area.w - w) / 2, area.y + (area.h - h) / 2, w, h, h * 0.12), boxP, (w + h) * 2.2);
  }
};
