import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ProgressStep } from '../api/research.api';
import { formatElapsed, RunActivity } from './RunActivity';

const steps: ProgressStep[] = [
  {
    id: 1,
    label: 'Leyendo biblegateway.com',
    state: 'done',
    detail: 'Génesis 22 · 4.200 caracteres',
    startedAt: '2026-11-13T05:00:00.000Z',
    endedAt: '2026-11-13T05:00:03.000Z',
  },
  {
    id: 2,
    label: 'Escribiendo el brief con gpt-5 (openai.com)',
    state: 'failed',
    detail: 'timeout',
    startedAt: '2026-11-13T05:00:03.000Z',
    endedAt: '2026-11-13T05:00:48.000Z',
  },
];

describe('RunActivity', () => {
  it('lists every step live while the research runs', () => {
    render(<RunActivity steps={steps} running />);
    expect(screen.getByText('Lo que está haciendo el agente')).toBeInTheDocument();
    expect(screen.getByText('Leyendo biblegateway.com')).toBeInTheDocument();
    expect(screen.getByText('Génesis 22 · 4.200 caracteres')).toBeInTheDocument();
    expect(screen.getByText('3 s')).toBeInTheDocument();
    expect(screen.getByText('45 s')).toBeInTheDocument();
  });

  it('says it is starting before the first step arrives', () => {
    render(<RunActivity steps={[]} running />);
    expect(screen.getByText('Arrancando la investigación…')).toBeInTheDocument();
  });

  it('takes the wording of the workshop that runs it', () => {
    render(
      <RunActivity
        steps={[]}
        running
        copy={{ live: 'Lo que está haciendo la IA', starting: 'Preparando el guion…' }}
      />,
    );
    expect(screen.getByText('Lo que está haciendo la IA')).toBeInTheDocument();
    expect(screen.getByText('Preparando el guion…')).toBeInTheDocument();
  });

  it('folds the last run once it ends', () => {
    render(<RunActivity steps={steps} running={false} />);
    expect(screen.queryByText('Leyendo biblegateway.com')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ver' }));
    expect(screen.getByText('timeout')).toBeInTheDocument();
  });

  it('renders nothing without a run', () => {
    const { container } = render(<RunActivity steps={[]} running={false} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('formats elapsed time', () => {
    expect(formatElapsed(4_400)).toBe('4 s');
    expect(formatElapsed(65_000)).toBe('1 min 05 s');
  });
});
