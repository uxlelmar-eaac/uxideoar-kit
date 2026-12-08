import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { StudioScene } from '../../lib/studioScene';
import SceneKindPanel from './SceneKindPanel';

const scene = (patch: Partial<StudioScene> = {}): StudioScene => ({
  id: 'a',
  text: 'Las ventas subieron',
  backgroundId: null,
  history: [],
  ...patch,
});

describe('SceneKindPanel', () => {
  it('picks a kind with an empty spec and goes back to the still', () => {
    const onChange = vi.fn();
    const { rerender } = render(<SceneKindPanel onChange={onChange} scene={scene()} />);
    fireEvent.change(screen.getByLabelText('Cómo se anima'), { target: { value: 'cartoon' } });
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'cartoon', spec: {} });

    rerender(<SceneKindPanel onChange={onChange} scene={scene({ kind: 'cartoon', spec: { mood: 'sad' } })} />);
    expect(screen.getByLabelText('Personaje')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Cómo se anima'), { target: { value: 'still' } });
    expect(onChange).toHaveBeenLastCalledWith({ kind: undefined, spec: undefined });
  });

  it('edits the fields of the kind and keeps spaces while typing', () => {
    const onChange = vi.fn();
    render(<SceneKindPanel onChange={onChange} scene={scene({ kind: 'whiteboard', spec: { icons: ['star'] } })} />);
    fireEvent.change(screen.getByLabelText('Titular'), { target: { value: 'Una idea ' } });
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'whiteboard', spec: { icons: ['star'], headline: 'Una idea ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reloj' }));
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'whiteboard', spec: { icons: ['star', 'clock'] } });
  });

  it('parses chart values when the field loses focus', () => {
    const onChange = vi.fn();
    render(<SceneKindPanel onChange={onChange} scene={scene({ kind: 'diagram', spec: { chart: 'bars' } })} />);
    const values = screen.getByLabelText('Valores (separados por punto y coma o espacio)');
    fireEvent.change(values, { target: { value: '40; 65 1,5' } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.blur(values);
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'diagram', spec: { chart: 'bars', values: [40, 65, 1.5] } });
  });
});
