/**
 * Picks a kind and spec for scenes the user left without one, from the text
 * alone: numbers become charts or big stats, lists become bullets, quotes a
 * talking character, the opening a title card. Only kinds the style allows
 * are used, so a card without `diagram` never gets a chart.
 */
import { assertSceneSpec, type SceneKind, type SceneSpec } from './scene-kind';

export interface PlannableScene {
  readonly text: string;
  readonly kind?: SceneKind;
  readonly spec?: SceneSpec;
}

export interface PlannedKind {
  readonly kind: SceneKind;
  readonly spec: SceneSpec;
}

const NUMBER_RE = /(\d+(?:[.,]\d+)?)\s*(%|por ciento)?((?:\s+[\p{L}]+){0,3})/gu;
const QUOTE_RE = /[«"“]([^«»"“”]{4,90})[»"”]/u;
const LIST_MARKERS_RE = /\b(primero|segundo|tercero|adem\u00e1s|por \u00faltimo|finalmente)\b/giu;
const BODY_KINDS: readonly SceneKind[] = ['whiteboard', 'cartoon', 'ai-video', 'avatar', 'still'];

const clip = (text: string, max: number): string => {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
};

const firstSentence = (text: string): string => text.split(/(?<=[.!?¿¡])\s+/u)[0] ?? text;

interface NumberHit {
  readonly value: number;
  readonly raw: string;
  readonly isPercent: boolean;
  readonly word: string | null;
}

const numbersIn = (text: string): NumberHit[] =>
  Array.from(text.matchAll(NUMBER_RE)).map((match) => ({
    value: Number(match[1].replace(',', '.')),
    raw: match[1],
    isPercent: Boolean(match[2]),
    word: (match[3] ?? '').split(/\s+/u).find((word) => word.length > 3) ?? null,
  }));

const isYear = (hit: NumberHit): boolean =>
  !hit.isPercent && /^\d{4}$/u.test(hit.raw) && hit.value >= 1900 && hit.value <= 2100;

/** Years name the figures next to them ("40% en 2024"): they become labels, not bars. */
const chartOf = (text: string, numbers: readonly NumberHit[]): Record<string, unknown> | null => {
  const years = numbers.filter(isYear);
  const figures = numbers.filter((hit) => !isYear(hit)).slice(0, 6);
  const title = clip(firstSentence(text), 90);
  if (figures.length >= 2) {
    const named = years.length === figures.length;
    return {
      chart: named ? 'line' : 'bars',
      title,
      values: figures.map((hit) => hit.value),
      labels: figures.map((hit, position) => clip(named ? years[position].raw : (hit.word ?? `#${position + 1}`), 40)),
      ...(figures.every((hit) => hit.isPercent) ? { unit: '%' } : {}),
    };
  }
  if (figures.length === 0 && years.length >= 2) {
    return { chart: 'timeline', title, steps: years.slice(0, 6).map((hit) => hit.raw) };
  }
  return null;
};

const listItems = (text: string): string[] => {
  const clauses = text
    .split(/[,;:]|\by\b/u)
    .map((part) => part.trim())
    .filter((part) => part.length >= 3);
  const markers = text.match(LIST_MARKERS_RE)?.length ?? 0;
  return clauses.length >= 3 || markers >= 2 ? clauses.slice(0, 5).map((item) => clip(item, 80)) : [];
};

const plan = (kind: SceneKind, spec: Record<string, unknown>): PlannedKind => ({
  kind,
  spec: assertSceneSpec(kind, spec),
});

/** The kind and spec one scene gets, or null when no allowed kind fits better than the still. */
export const planSceneKind = (
  text: string,
  index: number,
  allowed: ReadonlySet<SceneKind>,
): PlannedKind | null => {
  const numbers = numbersIn(text).filter((hit) => Number.isFinite(hit.value));
  const chart = numbers.length >= 2 ? chartOf(text, numbers) : null;
  if (chart && allowed.has('diagram')) return plan('diagram', chart);
  const figures = numbers.filter((hit) => !isYear(hit));
  if ((figures.length === 1 || numbers.length === 1) && allowed.has('motion-graphics')) {
    const hit = figures[0] ?? numbers[0];
    return plan('motion-graphics', {
      layout: 'stat',
      stat: { value: clip(`${hit.raw}${hit.isPercent ? '%' : ''}`, 16), label: clip(firstSentence(text), 60) },
    });
  }
  const quote = QUOTE_RE.exec(text)?.[1];
  if (quote && allowed.has('cartoon')) {
    return plan('cartoon', { action: 'talk', mood: 'happy', speech: clip(quote, 90) });
  }
  if (quote && allowed.has('motion-graphics')) {
    return plan('motion-graphics', { layout: 'quote', headline: clip(quote, 90) });
  }
  const items = listItems(text);
  if (items.length >= 3 && allowed.has('motion-graphics')) {
    return plan('motion-graphics', { layout: 'bullets', bullets: items });
  }
  if (index === 0 && allowed.has('motion-graphics')) {
    return plan('motion-graphics', { layout: 'title', headline: clip(firstSentence(text), 90) });
  }
  const body = BODY_KINDS.filter((kind) => allowed.has(kind));
  if (body.length === 0) return null;
  const kind = body[index % body.length];
  if (kind === 'still') return null;
  if (kind === 'whiteboard') return plan(kind, { headline: clip(firstSentence(text), 90) });
  if (kind === 'cartoon') return plan(kind, { action: index % 2 === 0 ? 'point' : 'talk' });
  return plan(kind, {});
};

/** Scenes with a kind of their own are kept; the rest get one from the planner. */
export const planSceneKinds = <T extends PlannableScene>(
  scenes: readonly T[],
  allowedKinds: readonly SceneKind[] | null | undefined,
): T[] => {
  const allowed = new Set(allowedKinds ?? []);
  if (allowed.size === 0) return [...scenes];
  return scenes.map((scene, index) => {
    if (scene.kind) return scene;
    const planned = planSceneKind(scene.text, index, allowed);
    return planned ? { ...scene, kind: planned.kind, spec: planned.spec } : scene;
  });
};
