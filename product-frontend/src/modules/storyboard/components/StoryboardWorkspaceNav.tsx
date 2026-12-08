'use client';

import React from 'react';
import { HiOutlineAdjustmentsHorizontal, HiOutlineClock, HiOutlinePhoto, HiOutlinePlay } from 'react-icons/hi2';
import { Button, SegmentedControl, type SplitViewPane } from '@/common/ui';
import styles from '../styles/Storyboard.module.css';

export type StoryboardView = 'scenes' | 'preview' | 'versions';

const COPY = {
  views: 'Vista',
  panes: 'Panel',
  base: 'Base',
  scenes: 'Escenas',
};

const VIEW_OPTIONS: Array<{ value: StoryboardView; label: string; icon: React.ReactNode }> = [
  { value: 'scenes', label: 'Escenas', icon: <HiOutlinePhoto /> },
  { value: 'preview', label: 'Vista previa', icon: <HiOutlinePlay /> },
  { value: 'versions', label: 'Versiones', icon: <HiOutlineClock /> },
];

/** Escenas, Vista previa and Versiones above the storyboard pane. */
export function StoryboardViewSwitcher({
  view,
  onChange,
}: {
  view: StoryboardView;
  onChange: (view: StoryboardView) => void;
}) {
  return (
    <div className={styles.switcher}>
      <SegmentedControl<StoryboardView>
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

/** Bottom bar on narrow screens: the storyboard base or its scenes. */
export function StoryboardPaneTabs({ pane, onChange }: { pane: SplitViewPane; onChange: (pane: SplitViewPane) => void }) {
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
        iconStart={<HiOutlinePhoto />}
        onClick={() => onChange('content')}
      >
        {COPY.scenes}
      </Button>
    </nav>
  );
}
