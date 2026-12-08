import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { ScriptBlock } from '../api/scripts.api';
import { ScriptBlockEditor, type ScriptBlockEditorProps } from './ScriptBlockEditor';

const blocks: ScriptBlock[] = [
  { id: 'b1', kind: 'hook', text: '¿Sabías que el ajolote regenera su corazón?', factIds: [] },
  { id: 'b2', kind: 'body', text: 'Lo hace en semanas.', factIds: ['f1'] },
];

const renderEditor = (overrides: Partial<ScriptBlockEditorProps> = {}) => {
  const props: ScriptBlockEditorProps = {
    blocks,
    onChange: vi.fn(),
    onApply: vi.fn(),
    onRewrite: vi.fn(),
    facts: [{ id: 'f1', text: 'Regenera el corazón en semanas.', sourceIds: [] }],
    allowedFactIds: ['f1'],
    issues: [],
    targetSeconds: 45,
    focusBlockId: null,
    ...overrides,
  };
  render(<ScriptBlockEditor {...props} />);
  return props;
};

describe('ScriptBlockEditor', () => {
  it('shows each block with its kind and the cited facts', () => {
    renderEditor();
    expect(screen.getByLabelText('Texto del bloque 1')).toHaveValue(blocks[0].text);
    expect(screen.getByLabelText('Texto del bloque 2')).toHaveValue(blocks[1].text);
    expect(screen.getByText('11 palabras', { exact: false })).toBeInTheDocument();
    expect(screen.getByText(/F1/)).toBeInTheDocument();
  });

  it('adds a body before the closing and moves blocks', async () => {
    const user = userEvent.setup();
    const props = renderEditor({
      blocks: [...blocks, { id: 'b3', kind: 'cta', text: 'Sígueme.', factIds: [] }],
    });
    await user.click(screen.getByRole('button', { name: /Agregar desarrollo/ }));
    expect(vi.mocked(props.onChange).mock.calls[0][0].map((block) => block.id)).toEqual(['b1', 'b2', 'b4', 'b3']);
    await user.click(screen.getAllByRole('button', { name: 'Bajar bloque' })[0]);
    expect(vi.mocked(props.onChange).mock.calls[1][0].map((block) => block.id)).toEqual(['b2', 'b1', 'b3']);
  });

  it('shows an AI rewrite side by side and applies it only when accepted', async () => {
    const user = userEvent.setup();
    const props = renderEditor({
      onRewrite: vi.fn().mockResolvedValue({
        blockId: 'b1',
        before: blocks[0].text,
        after: '¿Un corazón nuevo?',
        notice: null,
      }),
    });
    await user.click(screen.getAllByRole('button', { name: 'Reescribir con IA' })[0]);
    await user.click(screen.getByRole('menuitem', { name: 'Acortar' }));
    expect(props.onRewrite).toHaveBeenCalledWith({ blockId: 'b1', op: 'shorten', selection: undefined });
    expect(await screen.findByText('¿Un corazón nuevo?')).toBeInTheDocument();
    expect(props.onApply).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Aceptar' }));
    expect(props.onApply).toHaveBeenCalledWith(
      [{ ...blocks[0], text: '¿Un corazón nuevo?' }, blocks[1]],
      'Antes de reescribir «Gancho»',
    );
    expect(screen.queryByText('¿Un corazón nuevo?')).toBeNull();
  });

  it('drops a rewrite when discarded', async () => {
    const user = userEvent.setup();
    const props = renderEditor({
      onRewrite: vi.fn().mockResolvedValue({ blockId: 'b2', before: blocks[1].text, after: 'Rápido.', notice: null }),
    });
    await user.click(screen.getAllByRole('button', { name: 'Reescribir con IA' })[1]);
    await user.click(screen.getByRole('menuitem', { name: 'Simplificar' }));
    await user.click(await screen.findByRole('button', { name: 'Descartar' }));
    expect(screen.queryByText('Rápido.')).toBeNull();
    expect(props.onApply).not.toHaveBeenCalled();
  });

  it('shows the review issues of each block', () => {
    renderEditor({
      issues: [{ id: 'i1', kind: 'filler', severity: 'warning', blockId: 'b2', message: 'Muletilla: «básicamente».' }],
    });
    expect(screen.getByText('Muletilla: «básicamente».')).toBeInTheDocument();
  });

  it('extends the script to its target and applies the result as a version', async () => {
    const user = userEvent.setup();
    const extended = [...blocks, { id: 'b3', kind: 'body' as const, text: 'Más contenido.', factIds: [] }];
    const props = renderEditor({
      onExtend: vi.fn().mockResolvedValue({ blocks: extended, addedBlockIds: ['b3'], notice: null }),
    });
    await user.click(screen.getByRole('button', { name: /Seguir escribiendo/ }));
    expect(props.onExtend).toHaveBeenCalled();
    expect(props.onApply).toHaveBeenCalledWith(extended, 'Antes de seguir escribiendo');
  });

  it('hides the extend button once the script reaches its target', () => {
    renderEditor({ onExtend: vi.fn(), targetSeconds: 5 });
    expect(screen.queryByRole('button', { name: /Seguir escribiendo/ })).not.toBeInTheDocument();
  });
});

