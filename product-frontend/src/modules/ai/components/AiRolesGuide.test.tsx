import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { aiConnectionsCopy } from '../i18n/aiConnections.es';
import AiRolesGuide from './AiRolesGuide';

const visit = (search: string) => {
  window.history.replaceState(null, '', `/app/ai${search}`);
};

describe('AiRolesGuide', () => {
  afterEach(() => {
    window.sessionStorage.clear();
    visit('');
  });

  it('explains which connection writes and which paints', () => {
    visit('');
    render(<AiRolesGuide />);
    expect(screen.getByText(aiConnectionsCopy.roles.images)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Volver al estudio' })).toBeNull();
  });

  it('offers the way back to the studio project', async () => {
    visit(`?return=${encodeURIComponent('/app/studio?projectId=p1')}`);
    render(<AiRolesGuide />);
    const link = await screen.findByRole('link', { name: 'Volver al estudio' });
    expect(link).toHaveAttribute('href', '/app/studio?projectId=p1');
  });

  it('ignores a return path outside the app', () => {
    visit(`?return=${encodeURIComponent('https://evil.example')}`);
    render(<AiRolesGuide />);
    expect(screen.queryByRole('link', { name: 'Volver al estudio' })).toBeNull();
  });
});
