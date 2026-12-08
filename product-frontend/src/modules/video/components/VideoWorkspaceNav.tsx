'use client';

import React from 'react';
import {
  HiOutlineAdjustmentsHorizontal,
  HiOutlineChatBubbleBottomCenterText,
  HiOutlineFaceSmile,
  HiOutlineFilm,
  HiOutlinePhoto,
  HiOutlinePlay,
  HiOutlineRectangleGroup,
  HiOutlineScissors,
  HiOutlineShare,
  HiOutlineSparkles,
} from 'react-icons/hi2';
import { Button, SegmentedControl, type SplitViewPane } from '@/common/ui';
import styles from '../styles/VideoWorkspace.module.css';

export type VideoView =
  | 'montage'
  | 'formats'
  | 'captions'
  | 'avatar'
  | 'cover'
  | 'brand'
  | 'render'
  | 'cuts'
  | 'publish';

export const VIDEO_VIEWS: readonly VideoView[] = [
  'montage',
  'formats',
  'captions',
  'avatar',
  'cover',
  'brand',
  'render',
  'cuts',
  'publish',
];

export const isVideoView = (value: string | null): value is VideoView =>
  value !== null && (VIDEO_VIEWS as readonly string[]).includes(value);

const COPY = {
  views: 'Herramienta',
  panes: 'Panel',
  base: 'Base',
  video: 'Video',
};

const VIEW_OPTIONS: Array<{ value: VideoView; label: string; icon: React.ReactNode }> = [
  { value: 'montage', label: 'Montaje', icon: <HiOutlinePlay /> },
  { value: 'formats', label: 'Formatos', icon: <HiOutlineRectangleGroup /> },
  { value: 'captions', label: 'Subtítulos', icon: <HiOutlineChatBubbleBottomCenterText /> },
  { value: 'avatar', label: 'Avatar', icon: <HiOutlineFaceSmile /> },
  { value: 'cover', label: 'Portada', icon: <HiOutlinePhoto /> },
  { value: 'brand', label: 'Marca', icon: <HiOutlineSparkles /> },
  { value: 'render', label: 'Render', icon: <HiOutlineFilm /> },
  { value: 'cuts', label: 'Cortes', icon: <HiOutlineScissors /> },
  { value: 'publish', label: 'Publicar', icon: <HiOutlineShare /> },
];

/** The nine tools above the video pane. */
export function VideoViewSwitcher({ view, onChange }: { view: VideoView; onChange: (view: VideoView) => void }) {
  return (
    <div className={styles.switcher}>
      <SegmentedControl<VideoView>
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

/** Bottom bar on narrow screens: the video base or the tool. */
export function VideoPaneTabs({ pane, onChange }: { pane: SplitViewPane; onChange: (pane: SplitViewPane) => void }) {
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
        iconStart={<HiOutlineFilm />}
        onClick={() => onChange('content')}
      >
        {COPY.video}
      </Button>
    </nav>
  );
}
