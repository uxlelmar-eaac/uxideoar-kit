import type { BriefContent, BriefFact, FactVerdict } from './research-brief';

/** Source text the keyless methods read. */
export interface ExtractiveSource {
  readonly id: string;
  readonly title: string;
  readonly text: string;
}

const STOPWORDS = new Set(
  (
    'que para por con los las del una uno unos unas como mas pero sus sobre este esta estos estas ese esa ' +
    'entre cuando muy sin tambien fue han hay ser son era tiene desde hasta donde quien cual porque segun ' +
    'todo toda todos todas otro otra otros otras mismo misma puede pueden asi aqui ella ellos nos les ' +
    'the and for with that this from are was were has have had not but its into than then they them ' +
    'their which what when where who will would can could about also more most other some such'
  ).split(' '),
);

const MIN_SENTENCE_CHARS = 40;
const MAX_SENTENCE_CHARS = 400;
const MAX_FACTS = 8;
const MAX_FACTS_PER_SOURCE = 3;
const SUMMARY_SENTENCES = 3;
const NEAR_DUPLICATE_OVERLAP = 0.6;
const QUESTION_TERM_WEIGHT = 3;
const SUPPORTED_COVERAGE = 0.6;
const MAX_KEY_TERMS = 8;

const fold = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function contentTerms(text: string): string[] {
  return (fold(text).match(/[a-z0-9]{3,}/g) ?? []).filter(
    word => !STOPWORDS.has(word),
  );
}

export function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .split(
      /(?<=[.!?])\s+(?=[A-Z\u00c1\u00c9\u00cd\u00d3\u00da\u00d1\u00bf\u00a10-9"\u00ab])/,
    )
    .map(sentence => sentence.trim())
    .filter(
      sentence =>
        sentence.length >= MIN_SENTENCE_CHARS &&
        sentence.length <= MAX_SENTENCE_CHARS,
    );
}

interface ScoredSentence {
  readonly text: string;
  readonly sourceId: string;
  readonly sourceIndex: number;
  readonly position: number;
  readonly terms: Set<string>;
  readonly score: number;
}

function overlap(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const term of a) if (b.has(term)) shared += 1;
  return shared / Math.min(a.size, b.size);
}

/** Sentences ranked by question terms first, then by how central their words are across all sources. */
function rankSentences(
  question: string,
  sources: readonly ExtractiveSource[],
): ScoredSentence[] {
  const questionTerms = new Set(contentTerms(question));
  const sentences = sources.flatMap((source, sourceIndex) =>
    splitSentences(source.text).map((text, position) => ({
      text,
      sourceId: source.id,
      sourceIndex,
      position,
      terms: new Set(contentTerms(text)),
    })),
  );
  const frequency = new Map<string, number>();
  for (const sentence of sentences) {
    for (const term of sentence.terms)
      frequency.set(term, (frequency.get(term) ?? 0) + 1);
  }
  return sentences
    .map(sentence => {
      let raw = 0;
      for (const term of sentence.terms) {
        raw +=
          Math.log1p(frequency.get(term) ?? 0) +
          (questionTerms.has(term) ? QUESTION_TERM_WEIGHT : 0);
      }
      const leadBonus = sentence.position < 3 ? 1 : 0;
      return {
        ...sentence,
        score: raw / Math.sqrt(sentence.terms.size + 1) + leadBonus,
      };
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.sourceIndex - b.sourceIndex ||
        a.position - b.position,
    );
}

function pickDiverse(
  ranked: readonly ScoredSentence[],
  max: number,
): ScoredSentence[] {
  const picked: ScoredSentence[] = [];
  const perSource = new Map<string, number>();
  for (const sentence of ranked) {
    if (picked.length >= max) break;
    if ((perSource.get(sentence.sourceId) ?? 0) >= MAX_FACTS_PER_SOURCE)
      continue;
    if (
      picked.some(
        chosen =>
          overlap(chosen.terms, sentence.terms) > NEAR_DUPLICATE_OVERLAP,
      )
    )
      continue;
    picked.push(sentence);
    perSource.set(
      sentence.sourceId,
      (perSource.get(sentence.sourceId) ?? 0) + 1,
    );
  }
  return picked;
}

/** A brief without any model: real sentences from the sources, each citing where it came from. */
export function buildExtractiveBrief(
  question: string,
  sources: readonly ExtractiveSource[],
): BriefContent {
  const picked = pickDiverse(rankSentences(question, sources), MAX_FACTS);
  const inReadingOrder = [...picked].sort(
    (a, b) => a.sourceIndex - b.sourceIndex || a.position - b.position,
  );
  const facts: BriefFact[] = picked.map((sentence, index) => ({
    id: `f${index + 1}`,
    text: sentence.text,
    sourceIds: [sentence.sourceId],
    verdict: 'supported',
  }));
  const risks = [
    'Brief armado por extracción, sin modelo de IA: revisa la redacción y elige tú el ángulo.',
  ];
  if (sources.length < 2)
    risks.push('Hay una sola fuente: contrasta los datos con otra.');
  if (picked.some(sentence => /\d/.test(sentence.text))) {
    risks.push('Verifica cifras y fechas antes de narrarlas.');
  }
  return {
    summary: inReadingOrder
      .slice(0, SUMMARY_SENTENCES)
      .map(sentence => sentence.text)
      .join(' '),
    facts,
    angles: [],
    risks,
  };
}

/** A fact counts as backed when most of its key terms appear in one included source. */
export function checkFactsExtractively(
  facts: readonly BriefFact[],
  sources: readonly ExtractiveSource[],
): BriefFact[] {
  const sourceTerms = sources.map(source => ({
    id: source.id,
    terms: new Set(contentTerms(source.text)),
  }));
  return facts.map(fact => {
    const keyTerms = [...new Set(contentTerms(fact.text))].slice(
      0,
      MAX_KEY_TERMS,
    );
    let best: { id: string; coverage: number } | null = null;
    for (const source of sourceTerms) {
      const found = keyTerms.filter(term => source.terms.has(term)).length;
      const coverage = keyTerms.length ? found / keyTerms.length : 0;
      if (!best || coverage > best.coverage) best = { id: source.id, coverage };
    }
    const verdict: FactVerdict =
      best && best.coverage >= SUPPORTED_COVERAGE ? 'supported' : 'unsupported';
    const sourceIds =
      verdict === 'supported' && best && !fact.sourceIds.includes(best.id)
        ? [...fact.sourceIds, best.id]
        : [...fact.sourceIds];
    return { ...fact, verdict, sourceIds };
  });
}

/** The sentences that best answer a question, with their source ids. */
export function answerExtractively(
  question: string,
  sources: readonly ExtractiveSource[],
): { content: string; citations: string[] } {
  const picked = pickDiverse(
    rankSentences(question, sources),
    SUMMARY_SENTENCES,
  );
  if (picked.length === 0) {
    return {
      content: 'No encontré nada sobre eso en las fuentes incluidas.',
      citations: [],
    };
  }
  const numberOf = new Map(
    sources.map((source, index) => [source.id, index + 1]),
  );
  return {
    content: picked
      .map(sentence => `${sentence.text} [${numberOf.get(sentence.sourceId)}]`)
      .join('\n\n'),
    citations: [...new Set(picked.map(sentence => sentence.sourceId))],
  };
}
