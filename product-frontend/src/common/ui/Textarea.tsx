'use client';

import React, { useCallback, useLayoutEffect, useRef } from 'react';
import { Field, joinClassNames } from './Field';
import styles from './Textarea.module.css';

export interface TextareaProps extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'> {
  label: string;
  hint?: string;
  error?: string;
  id?: string;
  hideLabel?: boolean;
  /** Grows with its content up to `maxRows`. */
  autoGrow?: boolean;
  maxRows?: number;
}

/** Multi-line input built on `Field`; `autoGrow` fits the studio composer. */
export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, hint, error, id, required, hideLabel, autoGrow = false, maxRows = 12, rows = 3, className, onChange, ...rest },
  forwardedRef,
) {
  const innerRef = useRef<HTMLTextAreaElement | null>(null);

  const setRefs = useCallback(
    (node: HTMLTextAreaElement | null) => {
      innerRef.current = node;
      if (typeof forwardedRef === 'function') forwardedRef(node);
      else if (forwardedRef) forwardedRef.current = node;
    },
    [forwardedRef],
  );

  const fit = useCallback(() => {
    const node = innerRef.current;
    if (!autoGrow || !node) return;
    const lineHeight = parseFloat(getComputedStyle(node).lineHeight) || 20;
    node.style.height = 'auto';
    node.style.height = `${Math.min(node.scrollHeight, lineHeight * maxRows)}px`;
  }, [autoGrow, maxRows]);

  useLayoutEffect(fit, [fit, rest.value]);

  return (
    <Field label={label} hint={hint} error={error} required={required} id={id} hideLabel={hideLabel}>
      {control => (
        <textarea
          {...rest}
          {...control}
          ref={setRefs}
          rows={rows}
          onChange={event => {
            onChange?.(event);
            fit();
          }}
          className={joinClassNames(control.className, styles.textarea, autoGrow ? styles.autoGrow : '', className)}
        />
      )}
    </Field>
  );
});
