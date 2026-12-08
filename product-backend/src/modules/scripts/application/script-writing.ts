import type { ResearchBrief } from '../../research/domain/research-brief';
import type { StyleCatalogService } from '../../styles/application/style-catalog.service';
import type { PromptFact } from '../domain/script-prompts';
import type { ScriptsService } from './scripts.service';

export const MAX_ERROR_CHARS = 500;

export type ScriptRow = Awaited<ReturnType<ScriptsService['requireOwned']>>;

/** The brief behind a script and the question it answers (the title when there is no research). */
export async function loadResearch(
  scripts: ScriptsService,
  ownerId: number,
  row: ScriptRow,
): Promise<{ brief: ResearchBrief | null; question: string }> {
  const research = await scripts.researchOf(ownerId, row.researchId);
  const brief = await scripts.briefOf(ownerId, row.researchId);
  return { brief, question: research?.question ?? row.title };
}

/** Extra system prompt of the script's video style; a missing style is not an error. */
export async function styleExtraFor(
  styles: StyleCatalogService,
  row: ScriptRow,
  ownerId: number,
): Promise<string | undefined> {
  if (!row.styleId) return undefined;
  return (
    (await styles.scriptExtraFor(row.styleId, ownerId).catch(() => '')) ||
    undefined
  );
}

/** Brief facts in brief order, limited to the chosen ids. */
export function selectedFacts(
  brief: ResearchBrief | null,
  ids: readonly string[],
): PromptFact[] {
  if (!brief) return [];
  const wanted = new Set(ids);
  return brief.facts
    .filter(fact => wanted.has(fact.id))
    .map(fact => ({ id: fact.id, text: fact.text }));
}

export function messageOf(error: unknown): string {
  if (error && typeof error === 'object' && 'getResponse' in error) {
    const response = (error as { getResponse: () => unknown }).getResponse();
    if (typeof response === 'object' && response && 'message' in response) {
      return String(response.message);
    }
  }
  return error instanceof Error ? error.message : String(error);
}
