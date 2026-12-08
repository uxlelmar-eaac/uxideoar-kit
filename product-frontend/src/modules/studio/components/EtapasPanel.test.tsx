import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { StagesProgress } from '../api/styles.api';
import EtapasPanel from './EtapasPanel';

const progressWithJob: StagesProgress = {
  current: 4,
  finished: false,
  activeWait: null,
  hasActiveJob: true,
  stages: [
    {
      name: 'Research',
      readyKey: 'research.md',
      phase: 'idea',
      done: true,
      status: 'done',
      job: null,
    },
    {
      name: 'Script',
      readyKey: 'script.md',
      phase: 'script',
      done: true,
      status: 'done',
      job: null,
    },
    {
      name: 'Narration',
      readyKey: 'narration.wav',
      phase: 'sound',
      done: true,
      status: 'done',
      job: null,
    },
    {
      name: 'Scenes',
      readyKey: 'scenes.json',
      phase: 'video',
      done: true,
      status: 'done',
      job: null,
    },
    {
      name: 'Final',
      readyKey: 'out/final.mp4',
      phase: 'video',
      done: false,
      status: 'running',
      job: {
        id: 'job-1',
        status: 'RUNNING',
        progress: 40,
        stage: 'frames',
      },
    },
    {
      name: 'Cover',
      readyKey: 'cover.png',
      phase: 'delivery',
      done: false,
      status: 'pending',
      job: null,
    },
  ],
};

describe('EtapasPanel', () => {
  it('renders phase labels and Sloth-style statuses', () => {
    render(<EtapasPanel progress={progressWithJob} />);

    expect(screen.getByText('Idea')).toBeInTheDocument();
    expect(screen.getByText('Guion')).toBeInTheDocument();
    expect(screen.getByText('Sonido')).toBeInTheDocument();
    expect(screen.getByText('Video')).toBeInTheDocument();
    expect(screen.getByText('Entrega')).toBeInTheDocument();
    expect(screen.getAllByText(/en curso/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Pintando las escenas · 40%/)).toBeInTheDocument();
  });

  it('renders nothing without stages', () => {
    const { container } = render(
      <EtapasPanel
        progress={{
          stages: [],
          current: -1,
          finished: true,
          activeWait: null,
          hasActiveJob: false,
        }}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
