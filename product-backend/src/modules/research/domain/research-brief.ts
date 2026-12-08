import { z } from 'zod';

export const FACT_VERDICTS = ['supported', 'unsupported', 'disputed'] as const;
export type FactVerdict = (typeof FACT_VERDICTS)[number];

/** Who wrote the brief: the user's model, a model on their own machine, or plain extraction. */
export const BRIEF_ENGINES = ['llm', 'local-llm', 'extractive'] as const;
export type BriefEngine = (typeof BRIEF_ENGINES)[number];

const MAX_SUMMARY_CHARS = 4000;
const MAX_ITEM_CHARS = 800;
const MAX_FACTS = 30;
const MAX_ANGLES = 6;
const MAX_RISKS = 12;

const factSchema = z.object({
  id: z.string().min(1).max(40),
  text: z.string().trim().min(1).max(MAX_ITEM_CHARS),
  sourceIds: z.array(z.string().min(1).max(64)).max(12),
  verdict: z.enum(FACT_VERDICTS).nullable().optional(),
});

const angleSchema = z.object({
  id: z.string().min(1).max(40),
  hook: z.string().trim().min(1).max(MAX_ITEM_CHARS),
  pitch: z.string().trim().max(MAX_ITEM_CHARS),
});

export const researchBriefSchema = z.object({
  summary: z.string().trim().max(MAX_SUMMARY_CHARS),
  facts: z.array(factSchema).max(MAX_FACTS),
  angles: z.array(angleSchema).max(MAX_ANGLES),
  risks: z.array(z.string().trim().min(1).max(MAX_ITEM_CHARS)).max(MAX_RISKS),
  engine: z.enum(BRIEF_ENGINES),
  generatedAt: z.string().min(1),
});

export type ResearchBrief = z.infer<typeof researchBriefSchema>;
export type BriefFact = ResearchBrief['facts'][number];
export type BriefAngle = ResearchBrief['angles'][number];
export type BriefContent = Omit<ResearchBrief, 'engine' | 'generatedAt'>;

export function parseResearchBrief(value: unknown): ResearchBrief | null {
  const parsed = researchBriefSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** What a model is asked to answer: sources are cited by their 1-based number. */
const modelBriefSchema = z.object({
  summary: z.string().default(''),
  facts: z
    .array(
      z.object({
        text: z.string(),
        sources: z.array(z.coerce.number()).default([]),
      }),
    )
    .default([]),
  angles: z
    .array(z.object({ hook: z.string(), pitch: z.string().default('') }))
    .default([]),
  risks: z.array(z.string()).default([]),
});

/** First JSON object in a model answer, with or without a fenced block around it. */
export function extractJsonObject(raw: string): unknown {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1] ?? raw;
  const start = fenced.indexOf('{');
  const end = fenced.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(fenced.slice(start, end + 1));
  } catch {
    return null;
  }
}

const clip = (text: string, max: number): string => text.trim().slice(0, max);

/**
 * Model answer -> brief content. Source numbers map to `sourceIdsInOrder`;
 * numbers outside that list are dropped so a fact never cites a ghost source.
 */
export function parseModelBrief(
  raw: string,
  sourceIdsInOrder: readonly string[],
): BriefContent | null {
  const parsed = modelBriefSchema.safeParse(extractJsonObject(raw));
  if (!parsed.success) return null;
  const sourceIdOf = (n: number): string | undefined => sourceIdsInOrder[n - 1];
  const facts = parsed.data.facts
    .filter(fact => fact.text.trim())
    .slice(0, MAX_FACTS)
    .map((fact, index) => ({
      id: `f${index + 1}`,
      text: clip(fact.text, MAX_ITEM_CHARS),
      sourceIds: [
        ...new Set(
          fact.sources
            .map(sourceIdOf)
            .filter((id): id is string => Boolean(id)),
        ),
      ],
      verdict: null,
    }));
  const angles = parsed.data.angles
    .filter(angle => angle.hook.trim())
    .slice(0, MAX_ANGLES)
    .map((angle, index) => ({
      id: `a${index + 1}`,
      hook: clip(angle.hook, MAX_ITEM_CHARS),
      pitch: clip(angle.pitch, MAX_ITEM_CHARS),
    }));
  const risks = parsed.data.risks
    .map(risk => clip(risk, MAX_ITEM_CHARS))
    .filter(Boolean)
    .slice(0, MAX_RISKS);
  const summary = clip(parsed.data.summary, MAX_SUMMARY_CHARS);
  if (!summary && facts.length === 0) return null;
  return { summary, facts, angles, risks };
}

export interface BriefSourceRef {
  readonly id: string;
  readonly title: string;
  readonly url: string | null;
}

/** Markdown handed to the script draft: the brief, the chosen angle and the cited sources. */
export function briefToMarkdown(
  brief: BriefContent,
  context: {
    title: string;
    question: string;
    chosenAngleId: string | null;
    sources: readonly BriefSourceRef[];
  },
): string {
  const numberOf = new Map(
    context.sources.map((source, index) => [source.id, index + 1]),
  );
  const cite = (ids: readonly string[]): string => {
    const numbers = ids
      .map(id => numberOf.get(id))
      .filter((n): n is number => n !== undefined);
    return numbers.length ? ` [${numbers.join(', ')}]` : '';
  };
  const chosen = brief.angles.find(angle => angle.id === context.chosenAngleId);
  const lines: string[] = [
    `# ${context.title}`,
    '',
    `Pregunta: ${context.question}`,
    '',
  ];
  if (chosen) {
    lines.push('## Ángulo elegido', '', `**${chosen.hook}**`, chosen.pitch, '');
  }
  if (brief.summary) lines.push('## Resumen', '', brief.summary, '');
  if (brief.facts.length) {
    lines.push('## Hechos clave', '');
    for (const fact of brief.facts) {
      const flag =
        fact.verdict === 'unsupported'
          ? ' (sin respaldo)'
          : fact.verdict === 'disputed'
            ? ' (en disputa)'
            : '';
      lines.push(`- ${fact.text}${cite(fact.sourceIds)}${flag}`);
    }
    lines.push('');
  }
  const otherAngles = brief.angles.filter(angle => angle.id !== chosen?.id);
  if (otherAngles.length) {
    lines.push(chosen ? '## Otros ángulos' : '## Ángulos', '');
    for (const angle of otherAngles)
      lines.push(`- **${angle.hook}** ${angle.pitch}`.trimEnd());
    lines.push('');
  }
  if (brief.risks.length) {
    lines.push('## Riesgos', '', ...brief.risks.map(risk => `- ${risk}`), '');
  }
  if (context.sources.length) {
    lines.push('## Fuentes', '');
    context.sources.forEach((source, index) =>
      lines.push(
        `${index + 1}. ${source.title}${source.url ? ` — ${source.url}` : ''}`,
      ),
    );
  }
  return lines.join('\n').trim();
}
