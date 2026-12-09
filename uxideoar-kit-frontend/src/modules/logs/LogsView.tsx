'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, Card } from '@/common/ui';
import styles from './LogsView.module.css';

interface LogEntry {
  readonly service: string;
  readonly line: string;
  readonly ts: number;
}

const SERVICES = [
  { id: 'all', label: 'Todos' },
  { id: 'backend', label: 'backend' },
  { id: 'frontend', label: 'frontend' },
  { id: 'db', label: 'db' },
  { id: 'voice-clone', label: 'voz' },
  { id: 'motion', label: 'motion' },
  { id: 'manim', label: 'manim' },
  { id: 'matte', label: 'avatares' },
] as const;

const MAX_LINES = 2000;

/**
 * Visor de logs en vivo (SSE vía el BFF). Pausar detiene la incorporación de
 * líneas (el stream sigue en segundo plano y se recorta), Reanudar retoma,
 * Limpiar vacía el buffer y Copiar lleva todo al portapapeles.
 */
export function LogsView() {
  const [service, setService] = useState<string>('all');
  const [paused, setPaused] = useState(false);
  const [lines, setLines] = useState<readonly LogEntry[]>([]);
  const bufferRef = useRef<LogEntry[]>([]);
  const listRef = useRef<HTMLDivElement>(null);

  const streamUrl = useMemo(
    () =>
      `/api/kit/logs/stream?service=${encodeURIComponent(service)}&tail=200`,
    [service],
  );

  useEffect(() => {
    setLines([]);
    bufferRef.current = [];
    const source = new EventSource(streamUrl);
    source.onmessage = event => {
      try {
        const entry = JSON.parse(event.data) as LogEntry;
        bufferRef.current = [
          ...bufferRef.current.slice(-(MAX_LINES - 1)),
          entry,
        ];
      } catch {
        // Línea no JSON: se ignora.
      }
    };
    return () => source.close();
  }, [streamUrl]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (!paused && bufferRef.current.length > 0) {
        setLines(bufferRef.current);
        listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
      }
    }, 400);
    return () => clearInterval(timer);
  }, [paused]);

  const copyAll = useCallback(async () => {
    const text = lines
      .map(entry => `[${entry.service}] ${entry.line}`)
      .join('\n');
    await navigator.clipboard.writeText(text);
  }, [lines]);

  return (
    <Card
      title='Registros del stack'
      actions={
        <>
          <Button
            variant='secondary'
            size='sm'
            onClick={() => setPaused(value => !value)}
          >
            {paused ? 'Reanudar' : 'Pausar'}
          </Button>
          <Button variant='secondary' size='sm' onClick={() => setLines([])}>
            Limpiar
          </Button>
          <Button variant='secondary' size='sm' onClick={() => void copyAll()}>
            Copiar
          </Button>
        </>
      }
    >
      <div className={styles.toolbar}>
        {SERVICES.map(item => (
          <Button
            key={item.id}
            size='sm'
            variant={service === item.id ? 'primary' : 'ghost'}
            onClick={() => setService(item.id)}
          >
            {item.label}
          </Button>
        ))}
        {paused && (
          <span className={styles.pausedBadge} role='status'>
            PAUSADO
          </span>
        )}
      </div>
      <div
        ref={listRef}
        className={styles.logBox}
        aria-label='Salida de registros'
      >
        {lines.length === 0 && (
          <p className={styles.empty}>Sin registros todavía.</p>
        )}
        {lines.map((entry, index) => (
          <div key={`${entry.ts}-${index}`} className={styles.logLine}>
            <span className={styles.logService}>[{entry.service}]</span>{' '}
            <span>{entry.line}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}
