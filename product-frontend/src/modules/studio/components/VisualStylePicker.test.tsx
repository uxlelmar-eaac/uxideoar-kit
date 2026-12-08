import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import VisualStylePicker from './VisualStylePicker';
import { visualStyleChoiceOf, visualStyleField } from '../lib/visualStyles';

describe('VisualStylePicker', () => {
  it('offers none plus the eleven styles and emits the picked id', () => {
    const onChange = vi.fn();
    render(<VisualStylePicker lookId="plano" onChange={onChange} visualStyleId={null} />);
    const options = screen.getAllByRole('radio');
    expect(options).toHaveLength(12);
    expect(screen.getByRole('radio', { name: /Ninguno/ })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByRole('radio', { name: /Acuarela/ }));
    expect(onChange).toHaveBeenCalledWith('watercolor');
  });

  it('moves the choice with the arrow keys', () => {
    const onChange = vi.fn();
    render(<VisualStylePicker lookId="plano" onChange={onChange} visualStyleId="neon-hologram" />);
    fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'ArrowRight' });
    expect(onChange).toHaveBeenCalledWith('neon-cyberpunk');
    fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('warns that the style replaces a coloured look and that it needs images', () => {
    render(<VisualStylePicker lookId="mono" onChange={vi.fn()} visualStyleId="anime" />);
    expect(screen.getByText('El estilo visual reemplaza el color del look.')).toBeInTheDocument();
    expect(screen.getByText('necesita imágenes generadas', { exact: false })).toBeInTheDocument();
  });
});

describe('visual style request helpers', () => {
  it('drops unknown ids and leaves the field out for none', () => {
    expect(visualStyleChoiceOf('sepia')).toBeNull();
    expect(visualStyleChoiceOf('thermal')).toBe('thermal');
    expect(visualStyleField(null)).toEqual({});
    expect(visualStyleField('blueprint')).toEqual({ visualStyleId: 'blueprint' });
  });
});
