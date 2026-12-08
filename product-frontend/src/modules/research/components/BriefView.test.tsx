import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { ResearchDetail, ResearchSource } from '../api/research.api';
import { BriefView } from './BriefView';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const source = (id: string): ResearchSource => ({
  id,
  kind: 'URL',
  url: `https://example.org/${id}`,
  title: id,
  status: 'READY',
  error: null,
  included: true,
  excerpt: '',
  textLength: 10,
  meta: null,
  createdAt: '2026-11-12T00:00:00.000Z',
});

const research = (overrides: Partial<ResearchDetail> = {}): ResearchDetail => ({
  id: 'r1',
  title: 'Ajolotes',
  question: '¿Por qué regeneran?',
  status: 'READY',
  sourceCount: 2,
  projectCount: 0,
  engine: 'llm',
  createdAt: '',
  updatedAt: '',
  chosenAngleId: null,
  lastError: null,
  projects: [],
  sources: [source('s1'), source('s2')],
  brief: {
    summary: 'Regeneran tejidos.',
    facts: [{ id: 'f1', text: 'Regeneran el corazón.', sourceIds: ['s2'], verdict: 'disputed' }],
    angles: [{ id: 'a1', hook: 'El monstruo inmortal', pitch: 'Por qué no envejece' }],
    risks: ['Pocas fuentes'],
    engine: 'llm',
    generatedAt: '2026-11-12T00:00:00.000Z',
  },
  ...overrides,
});

const renderBrief = (detail: ResearchDetail) => {
  const props = { onRun: vi.fn(), onSave: vi.fn(), onCite: vi.fn() };
  render(<BriefView research={detail} running={false} {...props} />);
  return props;
};

describe('BriefView', () => {
  it('numbers citations by source order and opens the cited source', async () => {
    const user = userEvent.setup();
    const { onCite } = renderBrief(research());
    expect(screen.getByText('En disputa')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Leer la fuente 2: example.org' }));
    expect(onCite).toHaveBeenCalledWith('s2');
  });

  it('chooses the angle that goes to the script', async () => {
    const user = userEvent.setup();
    const { onSave } = renderBrief(research());
    expect(screen.getByRole('radio', { name: /Que el guion decida/ })).toBeChecked();
    expect(screen.getByText(/el guion decide/)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /El monstruo inmortal/ }));
    expect(onSave).toHaveBeenCalledWith({ chosenAngleId: 'a1' });
  });

  it('says which angle opens the script and lets the script decide again', async () => {
    const user = userEvent.setup();
    const { onSave } = renderBrief(research({ chosenAngleId: 'a1' }));
    expect(screen.getByRole('radio', { name: /El monstruo inmortal/ })).toBeChecked();
    expect(screen.getByText('El guion abrirá con:')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Que el guion decida/ }));
    expect(onSave).toHaveBeenCalledWith({ chosenAngleId: null });
  });

  it('edits a fact in place and flags facts without a source', async () => {
    const user = userEvent.setup();
    const { onSave } = renderBrief(research());
    await user.click(screen.getByRole('button', { name: 'Editar hecho' }));
    const field = screen.getByLabelText('Hecho 1');
    await user.clear(field);
    await user.type(field, 'Regeneran parte del corazón.{Enter}');
    expect(onSave).toHaveBeenLastCalledWith({
      brief: expect.objectContaining({
        facts: [expect.objectContaining({ id: 'f1', text: 'Regeneran parte del corazón.', verdict: undefined })],
      }) as unknown,
    });

    await user.type(screen.getByLabelText('Agregar un hecho'), 'Viven en Xochimilco');
    await user.click(screen.getByRole('button', { name: 'Agregar' }));
    expect(onSave).toHaveBeenLastCalledWith({
      brief: expect.objectContaining({
        facts: expect.arrayContaining([expect.objectContaining({ text: 'Viven en Xochimilco', sourceIds: [] })]),
      }) as unknown,
    });
  });

  it('summarizes verification and checks the facts from the section', async () => {
    const user = userEvent.setup();
    const onFactCheck = vi.fn();
    render(
      <BriefView research={research()} running={false} onRun={vi.fn()} onSave={vi.fn()} onCite={vi.fn()} onFactCheck={onFactCheck} />,
    );
    expect(screen.getByText('1 en disputa')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Verificar hechos' }));
    expect(onFactCheck).toHaveBeenCalledOnce();
  });

  it('offers to update the videos that use the research', async () => {
    const user = userEvent.setup();
    const onSyncProjects = vi.fn();
    render(
      <BriefView
        research={research({ projects: [{ id: 'p1', title: 'Video ajolote' }] })}
        running={false}
        onRun={vi.fn()}
        onSave={vi.fn()}
        onCite={vi.fn()}
        onSyncProjects={onSyncProjects}
      />,
    );
    expect(screen.getByText(/«Video ajolote»/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Actualizar videos' }));
    expect(onSyncProjects).toHaveBeenCalledOnce();
  });

  it('edits the brief: removes a fact and saves the summary on blur', async () => {
    const user = userEvent.setup();
    const { onSave } = renderBrief(research());
    await user.click(screen.getByRole('button', { name: 'Quitar hecho' }));
    expect(onSave).toHaveBeenLastCalledWith({ brief: expect.objectContaining({ facts: [] }) as unknown });

    const summary = screen.getByLabelText('Resumen');
    await user.clear(summary);
    await user.type(summary, 'Otro resumen');
    await user.tab();
    expect(onSave).toHaveBeenLastCalledWith({ brief: expect.objectContaining({ summary: 'Otro resumen' }) as unknown });
  });

  it('warns that an extractive brief has no model behind it', () => {
    const detail = research();
    renderBrief({ ...detail, brief: { ...detail.brief!, engine: 'extractive', angles: [] } });
    expect(screen.getByText(/sin modelo de IA/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Conectar modelo' })).toHaveAttribute('href', '/app/ai');
  });

  it('offers to investigate when there is no brief yet', async () => {
    const user = userEvent.setup();
    const { onRun } = renderBrief(research({ brief: null, sources: [] }));
    expect(screen.getByText(/fuentes en la web/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Investigar' }));
    expect(onRun).toHaveBeenCalledOnce();
  });
});
