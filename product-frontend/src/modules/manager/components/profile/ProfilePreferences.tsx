'use client';

import React, { useEffect, useState } from 'react';
import { Button, Card, SegmentedControl, Switch } from '@/common/ui';
import { MOBILE_MAX_WIDTH } from '@/common/config/breakpoints';
import styles from '../../styles/ProfilePage.module.css';
import {
  SIDEBAR_COMMAND_EVENT,
  SIDEBAR_STATE_EVENT,
  type SidebarCommand,
  type SidebarStateDetail,
} from '../SidebarAdmin';
import {
  SIDEBAR_MOBILE_POSITIONS,
  SIDEBAR_POSITION_LABEL,
  SIDEBAR_POSITIONS,
  type SidebarPosition,
} from '../SidebarAdmin.types';

const sendCommand = (command: SidebarCommand) =>
  window.dispatchEvent(new CustomEvent(SIDEBAR_COMMAND_EVENT, { detail: command }));

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Sidebar preferences (D5): the sidebar listens to window events, so this tab never imports its state. */
export default function ProfilePreferences() {
  const [state, setState] = useState<SidebarStateDetail | null>(null);
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    const onState = (event: Event) => setState((event as CustomEvent<SidebarStateDetail>).detail);
    window.addEventListener(SIDEBAR_STATE_EVENT, onState);
    setMobile(window.innerWidth <= MOBILE_MAX_WIDTH);
    sendCommand('sync');
    return () => window.removeEventListener(SIDEBAR_STATE_EVENT, onState);
  }, []);

  if (!state) {
    return (
      <Card title="Barra lateral" description="La barra lateral no está disponible en esta vista." />
    );
  }

  const positions = mobile ? SIDEBAR_MOBILE_POSITIONS : SIDEBAR_POSITIONS;
  const current = positions.includes(state.position) ? state.position : 'left';
  const movePosition = (target: SidebarPosition) => {
    const steps = (positions.indexOf(target) - positions.indexOf(current) + positions.length) % positions.length;
    for (let step = 0; step < steps; step += 1) sendCommand('cycle-position');
  };

  return (
    <Card title="Barra lateral" description="Dónde vive el menú y qué enlaces muestra.">
      <div className={styles.preferences}>
        <SegmentedControl
          label="Posición"
          options={positions.map(value => ({ value, label: capitalize(SIDEBAR_POSITION_LABEL[value]) }))}
          value={current}
          onChange={movePosition}
          disabled={state.hidden}
        />
        <Switch
          label="Mostrar la barra lateral"
          description="Si la ocultas, vuelve con el botón flotante del borde."
          checked={!state.hidden}
          onChange={event => sendCommand(event.target.checked ? 'show' : 'hide')}
        />
        <div className={styles.preferenceRow}>
          <p className={styles.preferenceHint}>
            {state.editMode
              ? 'Arrastra los enlaces en la barra y pulsa «Listo» al terminar.'
              : 'Cambia el orden de los enlaces del menú.'}
          </p>
          <Button variant="secondary" size="sm" onClick={() => sendCommand('toggle-edit')} disabled={state.hidden}>
            {state.editMode ? 'Terminar de reordenar' : 'Reordenar el menú'}
          </Button>
        </div>
      </div>
    </Card>
  );
}
