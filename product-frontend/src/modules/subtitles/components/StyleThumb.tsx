'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { SubtitleStyle } from '@/shared/subtitle-style';
import type { UserFontView } from '../api/subtitles.api';
import { previewAss, SAMPLE_LOOP_MS } from '../lib/previewAss';
import { usePreviewMeasurer } from '../lib/fontMetrics';
import { SubtitlePreview } from './SubtitlePreview';

/**
 * Animated gallery card preview. The JASSUB worker exists only while the card
 * is on screen, so a long gallery does not hold memory on phones.
 */
export function StyleThumb({
  style,
  name,
  userFonts,
}: {
  style: SubtitleStyle;
  name: string;
  userFonts: readonly UserFontView[];
}) {
  const box = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const measure = usePreviewMeasurer();
  const preview = useMemo(
    () =>
      previewAss({
        styles: { main: style },
        mainStyleId: 'main',
        format: '16:9',
        userFonts,
        measure,
      }),
    [style, userFonts, measure],
  );
  useEffect(() => {
    const node = box.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      rootMargin: '120px',
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={box}>
      {visible ? (
        <SubtitlePreview
          ass={preview.ass}
          faces={preview.faces}
          format="16:9"
          loopMs={SAMPLE_LOOP_MS}
          label={`Estilo ${name}`}
        />
      ) : (
        <SubtitlePreview.Placeholder format="16:9" />
      )}
    </div>
  );
}
