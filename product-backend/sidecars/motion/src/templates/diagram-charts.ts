/**
 * Data charts of the diagram kind: bars, line, pie and a side-by-side
 * comparison. Bars grow, lines draw, slices sweep and numbers count up.
 */
import type { SKRSContext2D } from '@napi-rs/canvas';
import { easeOutBack, easeOutCubic, fitText, font, phase, roundRect, stagger, strokeReveal } from '../draw/kit.ts';
import type { Palette } from '../theme.ts';

export interface DiagramData {
  readonly title: string;
  readonly labels: readonly string[];
  readonly values: readonly number[];
  readonly steps: readonly string[];
  readonly formula: string | null;
  readonly unit: string;
}

export interface ChartArea {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

const formatValue = (value: number, unit: string): string => {
  const rounded = Math.abs(value) >= 100 ? Math.round(value).toString() : (Math.round(value * 10) / 10).toString();
  return unit ? `${rounded}${unit === '%' ? '' : ' '}${unit}` : rounded;
};

const label = (ctx: SKRSContext2D, text: string, x: number, y: number, maxWidth: number, size: number, palette: Palette, colour = palette.inkSoft): void => {
  const fitted = fitText(ctx, text, { maxWidth, maxLines: 2, maxSize: size, minSize: size * 0.6, weight: 600, family: palette.font });
  ctx.font = font(600, fitted.size, palette.font);
  ctx.fillStyle = colour;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  fitted.lines.forEach((line, row) => ctx.fillText(line, x, y + row * fitted.lineHeight));
};

export const drawBars = (ctx: SKRSContext2D, data: DiagramData, area: ChartArea, palette: Palette, t: number, duration: number): void => {
  const values = data.values.length > 0 ? data.values : [3, 5, 4];
  const max = Math.max(...values.map(Math.abs), 1);
  const gap = area.w / values.length;
  const barW = gap * 0.6;
  const labelRoom = area.h * 0.16;
  const baseY = area.y + area.h - labelRoom;
  const plotH = area.h - labelRoom - area.h * 0.12;
  ctx.strokeStyle = palette.inkSoft;
  ctx.lineWidth = Math.max(2, area.w * 0.003);
  strokeReveal(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(area.x, baseY);
    ctx.lineTo(area.x + area.w, baseY);
  }, phase(t, 0, 0.5), area.w);
  const starts = stagger(values.length, 0.3, 1.4, duration);
  values.forEach((value, index) => {
    const p = easeOutBack(phase(t, starts[index], 0.8));
    const h = (Math.abs(value) / max) * plotH * p;
    const x = area.x + gap * index + (gap - barW) / 2;
    ctx.fillStyle = palette.series[index % palette.series.length];
    roundRect(ctx, x, baseY - h, barW, h, barW * 0.12);
    ctx.fill();
    ctx.font = font(800, Math.min(barW * 0.42, area.h * 0.07), palette.displayFont);
    ctx.fillStyle = palette.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.globalAlpha = Math.min(1, p);
    ctx.fillText(formatValue(value * Math.min(1, p), data.unit), x + barW / 2, baseY - h - area.h * 0.015);
    ctx.globalAlpha = 1;
    label(ctx, data.labels[index] ?? `#${index + 1}`, x + barW / 2, baseY + area.h * 0.02, gap * 0.95, area.h * 0.05, palette);
  });
};

export const drawLine = (ctx: SKRSContext2D, data: DiagramData, area: ChartArea, palette: Palette, t: number, duration: number): void => {
  const values = data.values.length > 1 ? data.values : [2, 4, 3, 6];
  const min = Math.min(...values, 0);
  const max = Math.max(...values, 1);
  const labelRoom = area.h * 0.14;
  const plotH = area.h - labelRoom - area.h * 0.1;
  const baseY = area.y + area.h - labelRoom;
  const step = area.w / (values.length - 1);
  const points = values.map((value, index) => ({
    x: area.x + step * index,
    y: baseY - ((value - min) / (max - min || 1)) * plotH,
  }));
  ctx.strokeStyle = palette.inkSoft;
  ctx.lineWidth = Math.max(2, area.w * 0.003);
  ctx.globalAlpha = 0.5;
  for (let row = 0; row <= 3; row += 1) {
    const y = baseY - (plotH * row) / 3;
    ctx.beginPath();
    ctx.moveTo(area.x, y);
    ctx.lineTo(area.x + area.w, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const drawP = easeOutCubic(phase(t, 0.3, Math.min(2, duration * 0.5)));
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = Math.max(4, area.w * 0.008);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  strokeReveal(ctx, () => {
    ctx.beginPath();
    points.forEach((point, index) => (index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y)));
  }, drawP, area.w * 3);
  points.forEach((point, index) => {
    const reached = drawP * (points.length - 1) >= index - 0.001;
    if (!reached) return;
    const pop = easeOutBack(phase(t, 0.3 + (index / Math.max(1, points.length - 1)) * Math.min(2, duration * 0.5), 0.35));
    ctx.fillStyle = palette.accentAlt;
    ctx.beginPath();
    ctx.arc(point.x, point.y, area.w * 0.012 * pop, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = font(700, area.h * 0.05, palette.font);
    ctx.fillStyle = palette.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(formatValue(values[index], data.unit), point.x, point.y - area.h * 0.03);
    label(ctx, data.labels[index] ?? '', point.x, baseY + area.h * 0.03, step * 0.95, area.h * 0.045, palette);
  });
};

export const drawPie = (ctx: SKRSContext2D, data: DiagramData, area: ChartArea, palette: Palette, t: number, duration: number): void => {
  const values = (data.values.length > 0 ? data.values : [50, 30, 20]).map(Math.abs);
  const total = values.reduce((sum, value) => sum + value, 0) || 1;
  const portrait = area.h > area.w;
  const radius = Math.min(portrait ? area.w : area.w * 0.5, area.h * (portrait ? 0.55 : 1)) * 0.42;
  const cx = portrait ? area.x + area.w / 2 : area.x + area.w * 0.3;
  const cy = portrait ? area.y + radius * 1.1 : area.y + area.h / 2;
  const sweep = easeOutCubic(phase(t, 0.2, Math.min(1.8, duration * 0.5)));
  let angle = -Math.PI / 2;
  values.forEach((value, index) => {
    const slice = (value / total) * Math.PI * 2 * sweep;
    ctx.fillStyle = palette.series[index % palette.series.length];
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, angle, angle + slice);
    ctx.closePath();
    ctx.fill();
    angle += slice;
  });
  if (sweep > 0) {
    ctx.fillStyle = palette.background;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  const legendX = portrait ? area.x + area.w * 0.12 : area.x + area.w * 0.62;
  const legendTop = portrait ? cy + radius * 1.25 : area.y + area.h * 0.2;
  const rowH = Math.min(area.h * 0.12, (area.y + area.h - legendTop) / values.length);
  const starts = stagger(values.length, 0.5, 1.4, duration);
  values.forEach((value, index) => {
    const p = easeOutCubic(phase(t, starts[index], 0.4));
    const y = legendTop + rowH * index;
    ctx.globalAlpha = p;
    ctx.fillStyle = palette.series[index % palette.series.length];
    roundRect(ctx, legendX, y, rowH * 0.5, rowH * 0.5, rowH * 0.12);
    ctx.fill();
    ctx.font = font(700, rowH * 0.38, palette.font);
    ctx.fillStyle = palette.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const share = `${Math.round((value / total) * 100)} %`;
    ctx.fillText(`${share}  ${data.labels[index] ?? ''}`.trim(), legendX + rowH * 0.7, y + rowH * 0.25);
    ctx.globalAlpha = 1;
  });
};

export const drawCompare = (ctx: SKRSContext2D, data: DiagramData, area: ChartArea, palette: Palette, t: number, duration: number): void => {
  const sides = [0, 1].map((index) => ({
    label: data.labels[index] ?? (index === 0 ? 'A' : 'B'),
    value: data.values[index] ?? null,
    colour: index === 0 ? palette.accent : palette.accentAlt,
  }));
  const colW = area.w / 2;
  const max = Math.max(...sides.map((side) => Math.abs(side.value ?? 0)), 1);
  const points = data.steps.length > 0 ? data.steps : [];
  sides.forEach((side, index) => {
    const p = easeOutCubic(phase(t, 0.2 + index * 0.35, 0.6));
    const x = area.x + colW * index + colW * 0.08;
    const w = colW * 0.84;
    ctx.globalAlpha = p;
    ctx.fillStyle = palette.backgroundAlt;
    roundRect(ctx, x, area.y, w, area.h, area.w * 0.02);
    ctx.fill();
    ctx.globalAlpha = 1;
    label(ctx, side.label, x + w / 2, area.y + area.h * 0.06, w * 0.9, area.h * 0.08, palette, side.colour);
    if (side.value !== null) {
      const grow = easeOutBack(phase(t, 0.7 + index * 0.35, 0.8));
      const barH = (Math.abs(side.value) / max) * area.h * 0.5 * grow;
      ctx.fillStyle = side.colour;
      roundRect(ctx, x + w * 0.3, area.y + area.h * 0.9 - barH, w * 0.4, barH, w * 0.05);
      ctx.fill();
      ctx.font = font(900, area.h * 0.08, palette.displayFont);
      ctx.fillStyle = palette.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(formatValue(side.value * Math.min(1, grow), data.unit), x + w / 2, area.y + area.h * 0.88 - barH);
    }
    const mine = points.filter((_, pointIndex) => pointIndex % 2 === index);
    const starts = stagger(mine.length, 1 + index * 0.2, 1.6, duration);
    mine.forEach((point, row) => {
      ctx.globalAlpha = easeOutCubic(phase(t, starts[row], 0.4));
      label(ctx, `• ${point}`, x + w / 2, area.y + area.h * (0.22 + row * 0.14), w * 0.85, area.h * 0.05, palette, palette.ink);
      ctx.globalAlpha = 1;
    });
  });
};
