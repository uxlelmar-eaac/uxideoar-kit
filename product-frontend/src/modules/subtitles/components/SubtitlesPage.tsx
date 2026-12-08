'use client';

import { useState } from 'react';
import { Tabs } from '@/common/ui';
import { StudioPageTitle } from '@/modules/studio/components/StudioPageTitle';
import styles from '../styles/Subtitles.module.css';
import { StyleGallery } from './StyleGallery';
import { VideoSubtitlesList } from './VideoSubtitlesList';

/** `/app/subtitulos`: the gallery of styles and the subtitles of the user's videos. */
export default function SubtitlesPage() {
  const [tab, setTab] = useState('styles');
  return (
    <div className={styles.page}>
      <StudioPageTitle title="Estilos de subtítulos" />
      <Tabs
        label="Subtítulos"
        value={tab}
        onChange={setTab}
        items={[
          { id: 'styles', label: 'Estilos', content: <StyleGallery /> },
          { id: 'videos', label: 'Subtítulos de tus videos', content: <VideoSubtitlesList /> },
        ]}
      />
    </div>
  );
}
