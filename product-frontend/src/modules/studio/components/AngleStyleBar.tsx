import { Button } from '@/common/ui';
import { useState } from 'react';
import type { ScriptDraftRequest, ScriptDraftTone } from '../api/render-jobs.api';
import { useAnglesMutation } from '../hooks/useRenderJobs';
import type { RenderLookId } from './LookPicker';
import type { VisualStyleChoice } from '../lib/visualStyles';
import styles from '../styles/StudioComposer.module.css';

const STYLE_KEY = 'uxideoar.studio-style';

export interface StudioStyle {
  styleId: string;
  formatId: string;
  templateId: string;
  tone: ScriptDraftTone;
  lookId: RenderLookId;
  /** Optional: drafts saved before visual styles existed have none. */
  visualStyleId?: VisualStyleChoice;
  musicAssetId: number | null;
}

const readStyle = (): StudioStyle | null => {
  const raw = window.localStorage.getItem(STYLE_KEY);
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as StudioStyle;
  } catch {
    return null;
  }
};

/** Asks for three hooks and remembers the current studio choices in the browser. */
export default function AngleStyleBar({
  canAsk,
  request,
  style,
  onPick,
  onRestore,
}: {
  canAsk: boolean;
  request: ScriptDraftRequest;
  style: StudioStyle;
  onPick: (hook: string) => void;
  onRestore: (style: StudioStyle) => void;
}) {
  const angles = useAnglesMutation();
  const [saved, setSaved] = useState(false);

  const ask = async () => {
    if (!canAsk) {
      return;
    }
    await angles.mutateAsync(request);
  };

  return (
    <div className={styles.draftRow}>
      <Button variant="secondary" disabled={!canAsk || angles.isPending} onClick={() => void ask()}>
        {angles.isPending ? 'Pensando…' : 'Tres ángulos'}
      </Button>
      <Button
        variant="secondary"

        onClick={() => {
          window.localStorage.setItem(STYLE_KEY, JSON.stringify(style));
          setSaved(true);
        }}
      >
        Guardar estilo
      </Button>
      <Button
        variant="secondary"

        onClick={() => {
          const stored = readStyle();
          if (stored) {
            onRestore(stored);
          }
        }}
      >
        Usar estilo
      </Button>
      {saved && <span className={styles.hint}>Estilo guardado en este navegador.</span>}
      {angles.isError && <p className={styles.alert}>{angles.error.message}</p>}
      {angles.data?.angles.map((hook: string) => (
        <Button variant="secondary" key={hook} onClick={() => onPick(hook)}>
          {hook}
        </Button>
      ))}
    </div>
  );
}
