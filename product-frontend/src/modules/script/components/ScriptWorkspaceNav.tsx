'use client';

import React from 'react';
import {
  HiOutlineAdjustmentsHorizontal,
  HiOutlineChatBubbleLeftRight,
  HiOutlineClipboardDocumentCheck,
  HiOutlineClock,
  HiOutlineDocumentText,
  HiOutlineMegaphone,
  HiOutlinePencilSquare,
  HiOutlinePresentationChartBar,
} from 'react-icons/hi2';
import { Button, SegmentedControl, type SplitViewPane } from '@/common/ui';
import styles from '../styles/ScriptWorkspace.module.css';

export type WorkspaceView = 'editor' | 'review' | 'read' | 'publish' | 'chat' | 'versions';

const COPY = {
  views: 'Vista',
  panes: 'Panel',
  base: 'Base',
  script: 'Guion',
};

const VIEW_OPTIONS: Array<{ value: WorkspaceView; label: string; icon: React.ReactNode }> = [
  { value: 'editor', label: 'Editor', icon: <HiOutlinePencilSquare /> },
  { value: 'review', label: 'Revisión', icon: <HiOutlineClipboardDocumentCheck /> },
  { value: 'read', label: 'Lectura', icon: <HiOutlinePresentationChartBar /> },
  { value: 'publish', label: 'Publicar', icon: <HiOutlineMegaphone /> },
  { value: 'chat', label: 'Chat', icon: <HiOutlineChatBubbleLeftRight /> },
  { value: 'versions', label: 'Versiones', icon: <HiOutlineClock /> },
];

/** Editor, Revisión, Lectura, Publicar, Chat and Versiones above the script pane. */
export function ScriptViewSwitcher({ view, onChange }: { view: WorkspaceView; onChange: (view: WorkspaceView) => void }) {
  return (
    <div className={styles.switcher}>
      <SegmentedControl<WorkspaceView>
        label={COPY.views}
        hideLabel
        size="sm"
        value={view}
        onChange={onChange}
        options={VIEW_OPTIONS}
      />
    </div>
  );
}

/** Bottom bar on narrow screens: the script base or the script itself. */
export function ScriptPaneTabs({ pane, onChange }: { pane: SplitViewPane; onChange: (pane: SplitViewPane) => void }) {
  return (
    <nav className={styles.bottomBar} aria-label={COPY.panes}>
      <Button
        variant="ghost"
        className={styles.bottomTab}
        aria-current={pane === 'sidebar'}
        iconStart={<HiOutlineAdjustmentsHorizontal />}
        onClick={() => onChange('sidebar')}
      >
        {COPY.base}
      </Button>
      <Button
        variant="ghost"
        className={styles.bottomTab}
        aria-current={pane === 'content'}
        iconStart={<HiOutlineDocumentText />}
        onClick={() => onChange('content')}
      >
        {COPY.script}
      </Button>
    </nav>
  );
}
