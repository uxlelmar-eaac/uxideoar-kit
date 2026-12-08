'use client';

import { IconButton } from '@/common/ui';
import { useState } from 'react';
import { HiOutlineClipboard, HiOutlineClipboardDocumentCheck } from 'react-icons/hi2';
import { preparationCopy as COPY } from '../../i18n/preparation.es';
import styles from '../../styles/PreparationPage.module.css';

const COPIED_FEEDBACK_MS = 1500;

/** A shell command with a copy button, for what the server cannot do itself. */
export function PreparationCommand({ commands }: { commands: readonly string[] }) {
  const [isCopied, setIsCopied] = useState(false);
  const text = commands.join('\n');
  const copyCommands = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setIsCopied(true);
      window.setTimeout(() => setIsCopied(false), COPIED_FEEDBACK_MS);
    } catch {
      setIsCopied(false);
    }
  };
  return (
    <div className={styles.command}>
      <pre className={styles.commandText}>
        <code>{text}</code>
      </pre>
      <IconButton
        size="sm"
        className={styles.copyButton}
        aria-label={isCopied ? COPY.copied : COPY.copy}
        icon={isCopied ? <HiOutlineClipboardDocumentCheck /> : <HiOutlineClipboard />}
        onClick={() => void copyCommands()}
      />
    </div>
  );
}
