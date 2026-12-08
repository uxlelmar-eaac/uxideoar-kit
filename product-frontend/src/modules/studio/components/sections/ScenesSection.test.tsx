import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { SceneActions } from '../../hooks/useScenesState';
import { useScenesState } from '../../hooks/useScenesState';
import type { StudioScene } from '../../lib/studioScene';
import ScenesSection from './ScenesSection';
import type { StudioSectionProps } from './studioSectionTypes';

vi.mock('../LookPicker', () => ({
  default: () => <div data-testid="look-picker" />,
}));
vi.mock('../TopicBatch', () => ({
  default: () => <div data-testid="topic-batch" />,
}));
vi.mock('../VoicePicker', () => ({
  default: () => <div data-testid="voice-picker" />,
}));
vi.mock('../MusicPicker', () => ({
  default: () => <div data-testid="music-picker" />,
}));
vi.mock('../AngleStyleBar', () => ({
  default: () => <div data-testid="angle-style-bar" />,
}));
vi.mock('./LinkedStoryboardCard', () => ({
  default: () => <div data-testid="linked-storyboard" />,
  useProjectStoryboard: () => ({ storyboardId: null }),
}));

function renderPanel(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const noopActions = (): SceneActions => ({
  replace: vi.fn(),
  splitFromScript: vi.fn(),
  add: vi.fn(),
  remove: vi.fn(),
  reorder: vi.fn(),
  update: vi.fn(),
  split: vi.fn(),
  mergeWithNext: vi.fn(),
  duplicate: vi.fn(),
  setBackground: vi.fn(),
  addVariants: vi.fn(),
  distributePhotos: vi.fn(),
  applyImages: vi.fn(),
});

const scene = (id: string, text: string, patch: Partial<StudioScene> = {}): StudioScene => ({
  id,
  text,
  backgroundId: null,
  history: [],
  ...patch,
});

const baseProps: StudioSectionProps = {
  projectId: null,
  progress: null,
  agentBusy: false,
  topicComposer: null,
  scenes: null,
  onVoiceCompleted: vi.fn(async () => undefined),
  formatId: 'youtube',
  onFormatChange: vi.fn(),
  hasFinishedVideo: false,
  lookId: 'plano' as const,
  onLookChange: vi.fn(),
  visualStyleId: null,
  onVisualStyleChange: vi.fn(),
  isBusy: false,
  onBatchCreate: vi.fn(async () => undefined),
  scriptText: 'Uno\n\nDos',
  onScriptChange: vi.fn(),
  onSplitScenes: vi.fn(),
  onMergeScenes: vi.fn(),
  sceneActions: noopActions(),
  sceneSaveStatus: 'idle',
  assets: [],
  voiceEnabled: false,
  onVoiceEnabledChange: vi.fn(),
  narrationAssetId: null,
  onNarrationChange: vi.fn(),
  voiceId: 'es-MX-DaliaNeural' as const,
  onVoiceChange: vi.fn(),
  musicOptions: [],
  musicAssetId: null,
  onMusicChange: vi.fn(),
  tone: 'didactico' as const,
  onToneChange: vi.fn(),
  durationSeconds: 60,
  onDurationChangeSeconds: vi.fn(),
  canDraft: false,
  draftPending: false,
  onDraft: vi.fn(),
  angleRequest: {
    topic: 'tema',
    tone: 'didactico' as const,
    durationSeconds: 60,
    styleId: 'explicativo',
  },
  studioStyle: {
    styleId: 'explicativo',
    formatId: 'youtube',
    templateId: 'clean',
    tone: 'didactico' as const,
    lookId: 'plano' as const,
    musicAssetId: null,
  },
  onAnglePick: vi.fn(),
  onStyleRestore: vi.fn(),
  draftMeta: null,
};

/** Real reducer behind the section, as StudioPage wires it. */
function LiveScenes({ initial, assets = [] }: { initial: StudioScene[]; assets?: StudioSectionProps['assets'] }) {
  const { scenes, actions } = useScenesState(initial);
  return (
    <ScenesSection
      {...baseProps}
      assets={assets}
      sceneActions={actions}
      scenes={scenes}
    />
  );
}

const photo = (id: number) => ({
  id,
  kind: 'IMAGE',
  name: `foto-${id}`,
  mimeType: 'image/png',
  byteSize: 1,
  createdAt: '2026-11-13T00:00:00Z',
  url: `/backend/assets/${id}/content`,
});

describe('ScenesSection', () => {
  it('shows the list, the inspector and the timeline when editing by scenes', () => {
    renderPanel(
      <ScenesSection {...baseProps} scenes={[scene('a', 'Primera'), scene('b', 'Segunda')]} />,
    );
    expect(screen.getByRole('region', { name: 'Vista previa de escenas' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Escenas' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Escena 1' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Imagen' })).toBeInTheDocument();
  });

  it('lets the user pick the visual style of the video', () => {
    const onVisualStyleChange = vi.fn();
    renderPanel(
      <ScenesSection {...baseProps} onVisualStyleChange={onVisualStyleChange} scenes={null} />,
    );
    fireEvent.click(screen.getByRole('radio', { name: name => name.includes('Cámara térmica') }));
    expect(onVisualStyleChange).toHaveBeenCalledWith('thermal');
  });

  it('hides the editor in full-script mode and offers to split', () => {
    const onSplitScenes = vi.fn();
    renderPanel(<ScenesSection {...baseProps} onSplitScenes={onSplitScenes} scenes={null} />);
    expect(
      screen.queryByRole('region', { name: 'Vista previa de escenas' }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Dividir guion en escenas' }));
    expect(onSplitScenes).toHaveBeenCalled();
  });

  it('moves the whole scene, with its image and length, when reordering', () => {
    renderPanel(
      <LiveScenes
        assets={[photo(9)]}
        initial={[scene('a', 'Primera', { backgroundId: 9, history: [9], durationSeconds: 7 }), scene('b', 'Segunda')]}
      />,
    );
    fireEvent.click(screen.getByLabelText('Bajar la escena 1'));
    const list = screen.getByRole('region', { name: 'Escenas' });
    const cards = within(list).getAllByRole('listitem');
    expect(within(cards[0]).getByText('Segunda')).toBeInTheDocument();
    expect(within(cards[0]).getByText('Sin imagen')).toBeInTheDocument();
    expect(within(cards[1]).getByText('Primera')).toBeInTheDocument();
    expect(within(cards[1]).getByText('7 s')).toBeInTheDocument();
    expect(within(cards[1]).queryByText('Sin imagen')).not.toBeInTheDocument();
  });

  it('removes the chosen scene and keeps the stills of the others', () => {
    renderPanel(
      <LiveScenes
        assets={[photo(9)]}
        initial={[scene('a', 'Uno'), scene('b', 'Dos'), scene('c', 'Tres', { backgroundId: 9, history: [9] })]}
      />,
    );
    fireEvent.click(screen.getByLabelText('Eliminar · Escena 2'));
    const cards = within(screen.getByRole('region', { name: 'Escenas' })).getAllByRole('listitem');
    expect(cards).toHaveLength(2);
    expect(within(cards[1]).getByText('Tres')).toBeInTheDocument();
    expect(within(cards[1]).queryByText('Sin imagen')).not.toBeInTheDocument();
  });

  it('edits the selected scene from the inspector', () => {
    renderPanel(<LiveScenes initial={[scene('a', 'Uno'), scene('b', 'Dos')]} />);
    fireEvent.click(screen.getByLabelText('Editar la escena 2'));
    const inspector = screen.getByRole('region', { name: 'Escena 2' });
    fireEvent.change(within(inspector).getByLabelText('Narración y subtítulo'), {
      target: { value: 'Dos editada' },
    });
    const cards = within(screen.getByRole('region', { name: 'Escenas' })).getAllByRole('listitem');
    expect(within(cards[1]).getByText('Dos editada')).toBeInTheDocument();
  });

  it('sets motion, transition and text position for one scene', () => {
    renderPanel(<LiveScenes initial={[scene('a', 'Uno')]} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Movimiento' }));
    fireEvent.change(screen.getByLabelText('Movimiento de cámara'), { target: { value: 'panLeft' } });
    fireEvent.change(screen.getByLabelText('Posición del texto'), { target: { value: 'top' } });
    fireEvent.change(screen.getByLabelText('Duración (segundos)'), { target: { value: '45' } });
    expect(screen.getByLabelText('Movimiento de cámara')).toHaveValue('panLeft');
    expect(screen.getByLabelText('Posición del texto')).toHaveValue('top');
    expect(screen.getByLabelText('Duración (segundos)')).toHaveValue(30);
    expect(screen.getByLabelText('Monitor de la escena en curso')).toHaveAttribute(
      'data-text-position',
      'top',
    );
  });

  it('picks an image from the scene history', () => {
    renderPanel(
      <LiveScenes
        assets={[photo(3), photo(4)]}
        initial={[scene('a', 'Uno', { backgroundId: 4, history: [3, 4] })]}
      />,
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Imagen' }));
    const older = screen.getByLabelText('Usar la imagen 2 del historial');
    expect(older).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(older);
    expect(screen.getByLabelText('Usar la imagen 2 del historial')).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows the save state of the storyboard', () => {
    renderPanel(<ScenesSection {...baseProps} sceneSaveStatus="saved" scenes={[scene('a', 'Uno')]} />);
    expect(screen.getByText('Guardado')).toBeInTheDocument();
  });
});
