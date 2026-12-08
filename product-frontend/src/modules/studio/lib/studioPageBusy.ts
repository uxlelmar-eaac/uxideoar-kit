/** Shared busy/canSubmit gates for StudioPage composer. */
export function studioPageGates(input: {
  createPending: boolean;
  draftPending: boolean;
  researching: boolean;
  agentBusy: boolean;
  hasReadyScript: boolean;
  topicReady: boolean;
  isMetaCard: boolean;
}): { isBusy: boolean; canSubmit: boolean; canDraft: boolean } {
  const isBusy =
    input.createPending ||
    input.draftPending ||
    input.researching ||
    input.agentBusy;
  return {
    isBusy,
    canSubmit:
      !isBusy &&
      (input.hasReadyScript || input.topicReady) &&
      !input.isMetaCard,
    canDraft: input.topicReady && !input.draftPending && !input.isMetaCard,
  };
}

export function studioComposerError(input: {
  attachError: string | null;
  submitError: string | null;
  sessionError: string | null;
  createError: string | null;
  draftError: string | null;
}): string | null {
  return (
    input.attachError ??
    input.submitError ??
    input.sessionError ??
    input.createError ??
    input.draftError
  );
}

export function studioSubmitLabel(input: {
  researching: boolean;
  illustrating?: boolean;
  draftPending: boolean;
  createPending: boolean;
}): string {
  if (input.researching) return 'Investigando fuentes…';
  if (input.illustrating) return 'Generando imágenes de las escenas…';
  if (input.draftPending) return 'Escribiendo guion…';
  if (input.createPending) return 'Enviando…';
  return '';
}
