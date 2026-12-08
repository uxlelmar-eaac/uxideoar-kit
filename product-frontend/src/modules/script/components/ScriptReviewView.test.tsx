import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { ScriptDetail } from '../api/scripts.api';
import { ScriptReviewView, type ScriptAiFixState } from './ScriptReviewView';

const scriptWith = (aiNotes: ScriptDetail['aiNotes']): ScriptDetail =>
  ({
    blocks: [{ id: 'b1', kind: 'hook', text: 'Gancho.', factIds: [] }],
    review: { issues: [], wordCount: 1, estimatedSeconds: 1, targetSeconds: 45 },
    aiNotes,
  }) as unknown as ScriptDetail;

const fixState = (overrides: Partial<ScriptAiFixState> = {}): ScriptAiFixState => ({
  run: vi.fn(),
  pending: false,
  error: null,
  changedCount: null,
  ...overrides,
});

const renderView = (script: ScriptDetail, aiFix: ScriptAiFixState) =>
  render(
    <ScriptReviewView script={script} onGoToBlock={vi.fn()} onAiReview={vi.fn()} aiReviewing={false} aiError={null} aiFix={aiFix} />,
  );

describe('ScriptReviewView — Arreglar con IA', () => {
  it('offers the fix once the model left notes', async () => {
    const aiFix = fixState();
    renderView(scriptWith({ notes: [{ blockId: 'b1', note: 'Gancho genérico.' }], generatedAt: '2026-11-20T10:00:00Z' }), aiFix);
    await userEvent.setup().click(screen.getByRole('button', { name: /Arreglar con IA/ }));
    expect(aiFix.run).toHaveBeenCalled();
  });

  it('hides the fix without notes and reports how many blocks changed', () => {
    renderView(scriptWith(null), fixState({ changedCount: 2 }));
    expect(screen.queryByRole('button', { name: /Arreglar con IA/ })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Arreglé 2 bloques');
  });
});
