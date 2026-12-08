'use client';

import React from 'react';
import {
  HiOutlineAdjustmentsHorizontal,
  HiOutlineBolt,
  HiOutlineChatBubbleBottomCenterText,
  HiOutlineClock,
  HiOutlineMicrophone,
  HiOutlineMusicalNote,
  HiOutlineSpeakerWave,
} from 'react-icons/hi2';
import { Button, SegmentedControl, type SplitViewPane } from '@/common/ui';
import styles from '../styles/AudioWorkspace.module.css';

export type AudioView = 'voice' | 'music' | 'effects' | 'mix' | 'captions' | 'versions';

const COPY = {
  views: 'Vista',
  panes: 'Panel',
  base: 'Base',
  track: 'Pista',
};

const VIEW_OPTIONS: Array<{ value: AudioView; label: string; icon: React.ReactNode }> = [
  { value: 'voice', label: 'Voz', icon: <HiOutlineMicrophone /> },
  { value: 'music', label: 'Música', icon: <HiOutlineMusicalNote /> },
  { value: 'effects', label: 'Efectos', icon: <HiOutlineBolt /> },
  { value: 'mix', label: 'Mezcla', icon: <HiOutlineSpeakerWave /> },
  { value: 'captions', label: 'Subtítulos', icon: <HiOutlineChatBubbleBottomCenterText /> },
  { value: 'versions', label: 'Versiones', icon: <HiOutlineClock /> },
];

/** Voz, Música, Efectos, Mezcla, Subtítulos and Versiones above the track pane. */
export function AudioViewSwitcher({ view, onChange }: { view: AudioView; onChange: (view: AudioView) => void }) {
  return (
    <div className={styles.switcher}>
      <SegmentedControl<AudioView>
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

/** Bottom bar on narrow screens: the track base or the track itself. */
export function AudioPaneTabs({ pane, onChange }: { pane: SplitViewPane; onChange: (pane: SplitViewPane) => void }) {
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
        iconStart={<HiOutlineMicrophone />}
        onClick={() => onChange('content')}
      >
        {COPY.track}
      </Button>
    </nav>
  );
}
