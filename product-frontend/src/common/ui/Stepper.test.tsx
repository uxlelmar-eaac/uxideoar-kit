import { render, screen, within } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';
import { Stepper } from './Stepper';

describe('Stepper', () => {
  const steps = [
    { id: 'script', label: 'Guion', state: 'done' as const },
    { id: 'images', label: 'Imágenes', state: 'current' as const },
    { id: 'render', label: 'Render', state: 'upcoming' as const },
  ];

  it('renders an ordered, labelled list with the current step marked', () => {
    render(<Stepper label="Etapas del video" steps={steps} />);
    const list = screen.getByRole('list', { name: 'Etapas del video' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[1]).toHaveAttribute('aria-current', 'step');
    expect(items[0]).not.toHaveAttribute('aria-current');
  });

  it('states each step status in text, not only with color', () => {
    render(<Stepper label="Etapas" steps={steps} stateLabels={{ upcoming: 'por hacer' }} />);
    expect(screen.getByText(', completada')).toBeInTheDocument();
    expect(screen.getByText(', por hacer')).toBeInTheDocument();
  });
});
