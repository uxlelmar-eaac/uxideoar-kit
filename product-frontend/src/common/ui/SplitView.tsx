import React from 'react';
import styles from './SplitView.module.css';

export type SplitViewPane = 'sidebar' | 'content';

export interface SplitViewProps {
  sidebar: React.ReactNode;
  content: React.ReactNode;
  sidebarLabel: string;
  /** Below 900 px only one pane fits: this is the one shown. */
  narrowPane?: SplitViewPane;
  className?: string;
}

/**
 * Sidebar beside content on wide screens (libadwaita `OverlaySplitView`);
 * on narrow screens the caller switches panes, usually from a bottom bar.
 */
export function SplitView({ sidebar, content, sidebarLabel, narrowPane = 'content', className }: SplitViewProps) {
  return (
    <div className={[styles.root, styles[`narrow-${narrowPane}`], className ?? ''].filter(Boolean).join(' ')}>
      <aside className={styles.sidebar} aria-label={sidebarLabel}>
        {sidebar}
      </aside>
      <div className={styles.content}>{content}</div>
    </div>
  );
}
