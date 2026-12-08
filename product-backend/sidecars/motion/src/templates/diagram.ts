/**
 * Diagram kind: picks the chart named in the spec and fills missing data
 * from the scene text (figures for charts, clauses for flows), so a bare
 * `{ chart: 'bars' }` still draws something true to the narration.
 */
import { drawBackdrop, easeOutCubic, fitText, font, phase } from '../draw/kit.ts';
import { firstSentence, specChoice, specNumbers, specText, specTexts } from '../payload.ts';
import type { FrameContext, Template } from '../render.ts';
import { drawBars, drawCompare, drawLine, drawPie, type DiagramData } from './diagram-charts.ts';
import { drawFlow, drawFormula, drawTimeline } from './diagram-flows.ts';

const CHARTS = ['bars', 'line', 'pie', 'flow', 'timeline', 'formula', 'compare'] as const;
type Chart = (typeof CHARTS)[number];

const DRAWERS = {
  bars: drawBars,
  line: drawLine,
  pie: drawPie,
  compare: drawCompare,
  flow: drawFlow,
  timeline: drawTimeline,
  formula: drawFormula,
} as const satisfies Record<Chart, unknown>;

export const numbersInText = (text: string): number[] =>
  Array.from(text.matchAll(/\d+(?:[.,]\d+)?/gu), (match) => Number(match[0].replace(',', '.'))).filter(Number.isFinite).slice(0, 8);

export const clausesInText = (text: string): string[] =>
  text
    .split(/[,;:.]|\s(?:y|luego|después|entonces)\s/u)
    .map((part) => part.trim())
    .filter((part) => part.length >= 3)
    .slice(0, 6)
    .map((part) => (part.length > 60 ? `${part.slice(0, 59)}…` : part));

export const diagramDataOf = (spec: Readonly<Record<string, unknown>>, text: string): DiagramData => {
  const values = specNumbers(spec, 'values');
  const steps = specTexts(spec, 'steps', 6, 60);
  return {
    title: specText(spec, 'title', 90) ?? firstSentence(text),
    labels: specTexts(spec, 'labels', 8, 40),
    values: values.length > 0 ? values : numbersInText(text),
    steps: steps.length > 0 ? steps : clausesInText(text),
    formula: specText(spec, 'formula', 120),
    unit: specText(spec, 'unit', 12) ?? (/%/u.test(text) ? '%' : ''),
  };
};

export const diagramTemplate: Template = async ({ payload, palette }) => {
  const chart = specChoice(payload.spec, 'chart', CHARTS, 'bars');
  const data = diagramDataOf(payload.spec, payload.text);
  const draw = DRAWERS[chart];

  return ({ ctx, width, height, t, duration }: FrameContext) => {
    const unit = Math.min(width, height);
    const margin = unit * 0.08;
    drawBackdrop(ctx, palette, width, height, t, duration);
    const title = fitText(ctx, data.title, { maxWidth: width - margin * 2, maxLines: 2, maxSize: unit * 0.08, minSize: unit * 0.04, weight: 800, family: palette.displayFont });
    ctx.font = font(800, title.size, palette.displayFont);
    ctx.fillStyle = palette.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.globalAlpha = easeOutCubic(phase(t, 0, 0.5));
    title.lines.forEach((line, row) => ctx.fillText(line, width / 2, margin + title.size + row * title.lineHeight));
    ctx.globalAlpha = 1;
    const top = margin + title.lineHeight * title.lines.length + unit * 0.06;
    draw(ctx, data, { x: margin, y: top, w: width - margin * 2, h: height - top - margin }, palette, t, duration);
  };
};
