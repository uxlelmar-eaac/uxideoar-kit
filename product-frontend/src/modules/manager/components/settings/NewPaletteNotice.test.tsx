import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NewPaletteNotice } from './NewPaletteNotice';

function renderNotice(hasSavedOverrides: boolean) {
  const onTryNewPalette = vi.fn();
  const onAdoptNewPalette = vi.fn();
  render(
    <NewPaletteNotice
      hasSavedOverrides={hasSavedOverrides}
      onTryNewPalette={onTryNewPalette}
      onAdoptNewPalette={onAdoptNewPalette}
    />,
  );
  return { onTryNewPalette, onAdoptNewPalette };
}

describe('NewPaletteNotice', () => {
  it('stays hidden for users without a saved palette', () => {
    renderNotice(false);
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('offers to try the new palette when the user has saved overrides', () => {
    const { onTryNewPalette } = renderNotice(true);
    expect(screen.getByRole('complementary', { name: 'Hay una paleta nueva por defecto' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Probarla' }));
    expect(onTryNewPalette).toHaveBeenCalledTimes(1);
  });

  it('can drop the saved palette in favour of the new default', () => {
    const { onAdoptNewPalette } = renderNotice(true);
    fireEvent.click(screen.getByRole('button', { name: 'Usar la nueva y borrar la mía' }));
    expect(onAdoptNewPalette).toHaveBeenCalledTimes(1);
  });
});
