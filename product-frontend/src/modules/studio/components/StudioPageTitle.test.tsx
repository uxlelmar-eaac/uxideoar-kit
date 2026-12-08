import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StudioPageTitle } from './StudioPageTitle';

describe('StudioPageTitle', () => {
  it('keeps the page heading for assistive tech without the visible header or stepper', () => {
    render(<StudioPageTitle title="Investigación" />);

    expect(screen.getByRole('heading', { level: 1, name: 'Investigación' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Secciones del estudio' })).not.toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('shows a thin progress line while a long task runs', () => {
    render(<StudioPageTitle title="Guion" busy />);
    expect(screen.getByRole('progressbar', { name: 'Guion' })).toBeInTheDocument();
  });
});
