import { z } from 'zod';
import {
  MAX_SCRIPT_LENGTH,
  WORDS_PER_MINUTE,
  countWords,
} from '../../render/domain/script-draft';

/** Hook opens, body explains, cta closes: the order a short video is told in. */
export const SCRIPT_BLOCK_KINDS = ['hook', 'body', 'cta'] as const;
export type ScriptBlockKind = (typeof SCRIPT_BLOCK_KINDS)[number];

export const MAX_BLOCKS = 24;
export const MAX_BLOCK_CHARS = 4000;

const blockSchema = z.object({
  id: z.string().trim().min(1).max(40),
  kind: z.enum(SCRIPT_BLOCK_KINDS),
  text: z.string().max(MAX_BLOCK_CHARS),
  factIds: z.array(z.string().min(1).max(40)).max(30).default([]),
  targetSeconds: z.number().int().min(1).max(300).nullable().optional(),
});

export type ScriptBlock = z.infer<typeof blockSchema>;

export class ScriptRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ScriptRuleError';
  }
}

/** Stored blocks: anything that does not parse reads as an empty script. */
export function parseScriptBlocks(value: unknown): ScriptBlock[] {
  const parsed = z.array(blockSchema).max(MAX_BLOCKS).safeParse(value);
  return parsed.success ? parsed.data : [];
}

/** Blocks sent by the editor: ids unique, size inside what the renderer accepts. */
export function assertScriptBlocks(value: unknown): ScriptBlock[] {
  const parsed = z.array(blockSchema).max(MAX_BLOCKS).safeParse(value);
  if (!parsed.success) {
    throw new ScriptRuleError(
      'blocks_invalid',
      'Los bloques del guion no tienen la forma esperada.',
    );
  }
  const ids = new Set(parsed.data.map(block => block.id));
  if (ids.size !== parsed.data.length) {
    throw new ScriptRuleError(
      'blocks_duplicated',
      'Dos bloques del guion tienen el mismo id.',
    );
  }
  if (toNarration(parsed.data).length > MAX_SCRIPT_LENGTH) {
    throw new ScriptRuleError(
      'script_too_long',
      `El guion no puede pasar de ${MAX_SCRIPT_LENGTH} caracteres.`,
    );
  }
  return parsed.data;
}

/** What the narrator reads and `script.md` stores: one paragraph per block. */
export function toNarration(blocks: readonly ScriptBlock[]): string {
  return blocks
    .map(block => block.text.trim())
    .filter(Boolean)
    .join('\n\n');
}

/** Old plain scripts: first paragraph hooks, last one closes, the rest explains. */
export function blocksFromNarration(text: string): ScriptBlock[] {
  const paragraphs = text
    .split(/\n{2,}/)
    .map(paragraph => paragraph.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean)
    .slice(0, MAX_BLOCKS);
  const last = paragraphs.length - 1;
  return paragraphs.map((paragraph, index) => ({
    id: `b${index + 1}`,
    kind:
      paragraphs.length === 1
        ? 'body'
        : index === 0
          ? 'hook'
          : index === last && paragraphs.length > 2
            ? 'cta'
            : 'body',
    text: paragraph,
    factIds: [],
  }));
}

export function estimateSeconds(text: string): number {
  const words = countWords(text);
  return words === 0
    ? 0
    : Math.max(1, Math.round((words / WORDS_PER_MINUTE) * 60));
}

export interface ScriptStats {
  wordCount: number;
  estimatedSeconds: number;
}

export function scriptStats(blocks: readonly ScriptBlock[]): ScriptStats {
  const narration = toNarration(blocks);
  return {
    wordCount: countWords(narration),
    estimatedSeconds: estimateSeconds(narration),
  };
}

const KIND_TITLE: Record<ScriptBlockKind, string> = {
  hook: 'Gancho',
  body: 'Desarrollo',
  cta: 'Cierre',
};

export const blockKindTitle = (kind: ScriptBlockKind): string =>
  KIND_TITLE[kind];

export interface ScriptPublish {
  title: string;
  description: string;
  hashtags: string[];
}

const publishSchema = z.object({
  title: z.string().trim().max(200).default(''),
  description: z.string().trim().max(5000).default(''),
  hashtags: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
});

export function parseScriptPublish(value: unknown): ScriptPublish | null {
  const parsed = publishSchema.safeParse(value);
  if (!parsed.success) return null;
  return {
    ...parsed.data,
    hashtags: parsed.data.hashtags.map(tag =>
      tag.startsWith('#') ? tag : `#${tag.replace(/\s+/g, '')}`,
    ),
  };
}

/** Markdown export: blocks with their kind, the cited facts and the publish copy. */
export function scriptToMarkdown(input: {
  title: string;
  blocks: readonly ScriptBlock[];
  facts: ReadonlyArray<{ id: string; text: string }>;
  publish: ScriptPublish | null;
}): string {
  const numberOf = new Map(
    input.facts.map((fact, index) => [fact.id, index + 1]),
  );
  const lines: string[] = [`# ${input.title}`, ''];
  for (const block of input.blocks) {
    const cites = block.factIds
      .map(id => numberOf.get(id))
      .filter((n): n is number => n !== undefined);
    lines.push(
      `## ${KIND_TITLE[block.kind]}${cites.length ? ` [${cites.map(n => `F${n}`).join(', ')}]` : ''}`,
      '',
      block.text.trim(),
      '',
    );
  }
  const cited = new Set(input.blocks.flatMap(block => block.factIds));
  const facts = input.facts.filter(fact => cited.has(fact.id));
  if (facts.length) {
    lines.push('## Hechos citados', '');
    for (const fact of facts)
      lines.push(`- F${numberOf.get(fact.id)}: ${fact.text}`);
    lines.push('');
  }
  if (input.publish) {
    lines.push('## Publicación', '');
    if (input.publish.title) lines.push(`**${input.publish.title}**`, '');
    if (input.publish.description) lines.push(input.publish.description, '');
    if (input.publish.hashtags.length)
      lines.push(input.publish.hashtags.join(' '), '');
  }
  return lines.join('\n').trim();
}
