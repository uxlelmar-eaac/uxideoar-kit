import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { StudioScene } from '../../lib/studioScene';
import SceneTimeline from './SceneTimeline';

const scene = (id: string, text: string, patch: Partial<StudioScene> = {}): StudioScene => ({
  id,
  text,
  backgroundId: null,
  history: [],
  ...patch,
});

describe('SceneTimeline', () => {
  it('sizes cells by the render seconds and selects on click', () => {
    const onSelect = vi.fn();
    render(
      <SceneTimeline
        onSelect={onSelect}
        scenes={[scene('a', 'Primera idea'), scene('b', 'Segunda idea')]}
        seconds={[3, 5]}
      />,
    );
    expect(screen.getByLabelText('Monitor de la escena en curso')).toBeInTheDocument();
    expect(screen.getByText('3 s')).toBeInTheDocument();
    expect(screen.getByText('5 s')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Ir a la escena 2'));
    expect(onSelect).toHaveBeenCalledWith('b');
    expect(screen.getByLabelText('Escena 2')).toHaveAttribute('aria-current', 'true');
  });

  it('jumps to the scene selected elsewhere', () => {
    const scenes = [scene('a', 'Uno'), scene('b', 'Dos')];
    const { rerender } = render(<SceneTimeline scenes={scenes} seconds={[4, 4]} selectedId="a" />);
    rerender(<SceneTimeline scenes={scenes} seconds={[4, 4]} selectedId="b" />);
    expect(screen.getByLabelText('Escena 2')).toHaveAttribute('aria-current', 'true');
    expect(screen.getByLabelText('Ir a la escena 2')).toHaveAttribute('aria-pressed', 'true');
  });

  it('moves the playhead with the arrow keys', () => {
    render(<SceneTimeline scenes={[scene('a', 'Uno'), scene('b', 'Dos')]} seconds={[1, 4]} />);
    const slider = screen.getByRole('slider');
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(slider).toHaveAttribute('aria-valuenow', '2');
    expect(screen.getByLabelText('Escena 2')).toHaveAttribute('aria-current', 'true');
  });

  it('fires onReferScene for chat reference', () => {
    const onReferScene = vi.fn();
    render(<SceneTimeline onReferScene={onReferScene} scenes={[scene('a', 'Idea')]} seconds={[5]} />);
    fireEvent.click(screen.getByLabelText('Pedir cambio de la escena 1'));
    expect(onReferScene).toHaveBeenCalledWith(0);
  });

  it('shows the empty hint when there are no scenes with text', () => {
    render(<SceneTimeline scenes={[]} seconds={[]} />);
    expect(screen.getByText(/texto a las escenas/)).toBeInTheDocument();
  });
});
