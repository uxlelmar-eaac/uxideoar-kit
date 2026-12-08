import { Button, Textarea } from '@/common/ui';
import { useState } from 'react';
import styles from '../styles/StudioComposer.module.css';

const MAX_TOPICS = 5;
const MIN_TOPIC = 3;

/** One downloadable job per line. No publish step and no image generation. */
export default function TopicBatch({
  disabled,
  onCreate,
}: {
  disabled: boolean;
  onCreate: (scriptText: string) => Promise<unknown>;
}) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [queued, setQueued] = useState(0);
  const lines = text
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.length >= MIN_TOPIC)
    .slice(0, MAX_TOPICS);

  const run = async () => {
    setBusy(true);
    try {
      for (const line of lines) {
        await onCreate(line);
      }
      setQueued(lines.length);
      setText('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.draftRow}>
      <Textarea
        label="Varios temas"
        className={styles.textarea}
        id="batch"
        onChange={event => setText(event.target.value)}
        placeholder="Un tema por línea, hasta cinco"
        value={text}
      />
      <Button
        variant="secondary"

        disabled={disabled || busy || lines.length === 0}
        onClick={() => void run()}
      >
        {busy ? 'Armando…' : 'Un video por tema'}
      </Button>
      {queued > 0 && <p className={styles.hint}>{queued} videos en cola.</p>}
    </div>
  );
}
