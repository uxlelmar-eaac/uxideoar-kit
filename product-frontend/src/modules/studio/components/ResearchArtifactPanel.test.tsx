import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ResearchArtifactPanel from './ResearchArtifactPanel';

vi.mock('../hooks/useProjectArtifact', () => ({
  useProjectArtifact: () => ({
    isLoading: false,
    isError: false,
    data: {
      readyKey: 'research.md',
      textContent: '# Sources\n\nTema: Climate\nTexto:\nWarming trends.',
    },
    error: null,
  }),
}));

describe('ResearchArtifactPanel', () => {
  it('shows research markdown when the stage is done', () => {
    render(
      <ResearchArtifactPanel
        progress={{
          current: 1,
          finished: false,
          hasActiveJob: false,
          activeWait: null,
          stages: [
            {
              name: 'Sources',
              readyKey: 'research.md',
              phase: 'idea',
              done: true,
              status: 'done',
              job: null,
            },
          ],
        }}
        projectId="proj-1"
      />,
    );
    expect(screen.getByLabelText('Fuentes investigadas')).toBeInTheDocument();
    expect(screen.getByText(/Tema: Climate/)).toBeInTheDocument();
  });

  it('renders nothing without a done research stage', () => {
    const { container } = render(
      <ResearchArtifactPanel
        progress={{
          current: 0,
          finished: false,
          hasActiveJob: false,
          activeWait: null,
          stages: [
            {
              name: 'Sources',
              readyKey: 'research.md',
              phase: 'idea',
              done: false,
              status: 'pending',
              job: null,
            },
          ],
        }}
        projectId="proj-1"
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
