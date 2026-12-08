import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SceneActions } from '../../hooks/useScenesState';
import type { StudioScene } from '../../lib/studioScene';
import SceneImagePanel from './SceneImagePanel';

const generateSceneImages = vi.fn();
const uploadAsset = vi.fn();
vi.mock('@/modules/assets/hooks/useAssets', async () => {
  const { useMutation } = await import('@tanstack/react-query');
  return { useUploadAssetMutation: () => useMutation({ mutationFn: (file: File) => uploadAsset(file) }) };
});
vi.mock('../sections/SceneMaker', () => ({ default: () => <div data-testid="scene-maker" /> }));

const actionsMock = () =>
  ({
    update: vi.fn(),
    setBackground: vi.fn(),
    addVariants: vi.fn(),
  }) as unknown as SceneActions;

const scene: StudioScene = {
  id: 'a',
  text: 'Un faro en la tormenta',
  imagePrompt: 'faro de noche',
  backgroundId: null,
  history: [],
};

function renderPanel(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('SceneImagePanel', () => {
  beforeEach(() => {
    generateSceneImages.mockReset();
    uploadAsset.mockReset();
  });

  it('generates the chosen number of variants from the image prompt', async () => {
    generateSceneImages.mockResolvedValue({ assets: [{ id: 7 }, { id: 8 }], failedCount: 1 });
    const actions = actionsMock();
    renderPanel(
      <SceneImagePanel
        actions={actions}
        assets={[]}
        frame={{ width: 1280, height: 720 }}
        generateImages={generateSceneImages}
        scene={scene}
        visualStyleId={null}
      />,
    );
    fireEvent.click(screen.getByRole('radio', { name: '2' }));
    fireEvent.click(screen.getByRole('button', { name: /Generar 2 variantes/ }));
    await waitFor(() => expect(actions.addVariants).toHaveBeenCalledWith('a', [7, 8]));
    expect(generateSceneImages).toHaveBeenCalledWith({
      text: 'Un faro en la tormenta',
      imagePrompt: 'faro de noche',
      count: 2,
    });
    expect(await screen.findByText('1 variante(s) no se pudieron generar.')).toBeInTheDocument();
  });

  it('needs somewhere to generate for', () => {
    renderPanel(
      <SceneImagePanel
        actions={actionsMock()}
        assets={[]}
        frame={{ width: 1280, height: 720 }}
        generateImages={null}
        scene={scene}
        visualStyleId={null}
      />,
    );
    expect(screen.getByRole('button', { name: /Generar imagen/ })).toBeDisabled();
  });

  it('uses an uploaded image as the scene background', async () => {
    uploadAsset.mockResolvedValue({ id: 33 });
    const actions = actionsMock();
    renderPanel(
      <SceneImagePanel
        actions={actions}
        assets={[]}
        frame={{ width: 1280, height: 720 }}
        generateImages={generateSceneImages}
        scene={scene}
        visualStyleId={null}
      />,
    );
    const file = new File(['x'], 'foto.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText('Subir imagen o clip'), { target: { files: [file] } });
    await waitFor(() => expect(actions.setBackground).toHaveBeenCalledWith('a', 33));
    expect(uploadAsset).toHaveBeenCalledWith(file);
  });

  it('copies the scene text into the image prompt', () => {
    const actions = actionsMock();
    renderPanel(
      <SceneImagePanel
        actions={actions}
        assets={[]}
        frame={{ width: 1280, height: 720 }}
        generateImages={generateSceneImages}
        scene={scene}
        visualStyleId={null}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Usar texto de la escena' }));
    expect(actions.update).toHaveBeenCalledWith('a', { imagePrompt: 'Un faro en la tormenta' });
  });
});
