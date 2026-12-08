import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ProfilePreferences from './ProfilePreferences';
import { SIDEBAR_COMMAND_EVENT, SIDEBAR_STATE_EVENT, type SidebarStateDetail } from '../SidebarAdmin';

const commands: string[] = [];
const recordCommand = (event: Event) => commands.push((event as CustomEvent<string>).detail);

function answerSync(detail: SidebarStateDetail) {
  const reply = (event: Event) => {
    if ((event as CustomEvent<string>).detail === 'sync') {
      window.dispatchEvent(new CustomEvent(SIDEBAR_STATE_EVENT, { detail }));
    }
  };
  window.addEventListener(SIDEBAR_COMMAND_EVENT, reply);
  return () => window.removeEventListener(SIDEBAR_COMMAND_EVENT, reply);
}

describe('ProfilePreferences', () => {
  afterEach(() => {
    window.removeEventListener(SIDEBAR_COMMAND_EVENT, recordCommand);
    commands.length = 0;
    vi.restoreAllMocks();
  });

  it('explains when no sidebar answers', () => {
    render(<ProfilePreferences />);
    expect(screen.getByText('La barra lateral no está disponible en esta vista.')).toBeInTheDocument();
  });

  it('drives the sidebar through window events', async () => {
    const user = userEvent.setup();
    const stop = answerSync({ position: 'left', hidden: false, editMode: false });
    window.addEventListener(SIDEBAR_COMMAND_EVENT, recordCommand);
    render(<ProfilePreferences />);
    commands.length = 0;

    await user.click(screen.getByRole('radio', { name: 'Arriba' }));
    expect(commands).toEqual(['cycle-position', 'cycle-position']);

    commands.length = 0;
    await user.click(screen.getByRole('switch', { name: /Mostrar la barra lateral/ }));
    expect(commands).toEqual(['hide']);

    commands.length = 0;
    await user.click(screen.getByRole('button', { name: 'Reordenar el menú' }));
    expect(commands).toEqual(['toggle-edit']);
    stop();
  });
});
