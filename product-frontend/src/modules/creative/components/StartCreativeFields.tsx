'use client';

import { useEffect } from 'react';
import { Button, Select } from '@/common/ui';
import type { VerticalId, VideoTemplate } from '../api/creative.api';
import { useCreativeCatalog, useCreativeProfile, usePresenters } from '../hooks/useCreative';
import { durationLabel, templatesFor } from '../lib/creativeChoices';
import styles from '../styles/Creative.module.css';

export interface StartCreativeChoice {
  vertical: VerticalId | null;
  templateId: string | null;
  presenterId: string | null;
}

const NONE = '';

const COPY = {
  vertical: 'Nicho',
  verticalHint: 'Guía el tono, la estructura y el cierre del guion.',
  templates: 'Plantilla',
  templatesHint: 'Fija la duración, el ritmo de escenas, el estilo y la llamada a la acción.',
  noTemplate: 'Sin plantilla',
  recommended: 'Recomendada',
  presenter: 'Presentador',
  noPresenter: 'Sin presentador',
  perScene: (seconds: number) => `~${seconds} s por escena`,
};

/** «Nuevo video»: niche, format template (recommended first) and presenter. */
export default function StartCreativeFields({
  value,
  onChange,
  onTemplate,
}: {
  value: StartCreativeChoice;
  onChange: (next: StartCreativeChoice) => void;
  /** The picked template, so the page can apply its format. */
  onTemplate?: (template: VideoTemplate | null) => void;
}) {
  const catalog = useCreativeCatalog();
  const profile = useCreativeProfile();
  const presenters = usePresenters();
  const verticals = Array.isArray(catalog.data?.verticals) ? catalog.data.verticals : [];
  const presenterList = Array.isArray(presenters.data) ? presenters.data : [];
  const profileVertical = profile.data?.vertical;
  const verticalId = value.vertical ?? profileVertical ?? 'general';
  const vertical = verticals.find((item) => item.id === verticalId);
  const templates = templatesFor(vertical, Array.isArray(catalog.data?.templates) ? catalog.data.templates : []);

  useEffect(() => {
    if (value.vertical === null && profileVertical) onChange({ ...value, vertical: profileVertical });
  }, [profileVertical, value, onChange]);

  const pickTemplate = (template: VideoTemplate | null) => {
    onChange({ ...value, templateId: template?.id ?? null });
    onTemplate?.(template);
  };

  if (verticals.length === 0) return null;
  return (
    <section className={styles.panel} aria-label={COPY.templates}>
      <div className={styles.fields}>
        <Select
          id="start-vertical"
          label={COPY.vertical}
          value={verticalId}
          onChange={(event) => onChange({ ...value, vertical: event.target.value as VerticalId })}
          options={verticals.map((item) => ({ value: item.id, label: item.label }))}
        />
        <Select
          id="start-presenter"
          label={COPY.presenter}
          value={value.presenterId ?? NONE}
          onChange={(event) => onChange({ ...value, presenterId: event.target.value || null })}
          options={[
            { value: NONE, label: COPY.noPresenter },
            ...presenterList.map((item) => ({ value: item.id, label: item.name })),
          ]}
        />
      </div>
      <p className={styles.muted}>{vertical?.description ?? COPY.verticalHint}</p>
      <p className={styles.templateName}>{COPY.templates}</p>
      <p className={styles.muted}>{COPY.templatesHint}</p>
      <ul className={styles.templates}>
        <li>
          <Button
            variant="ghost"
            className={styles.template}
            aria-pressed={value.templateId === null}
            onClick={() => pickTemplate(null)}
          >
            <span className={styles.templateName}>{COPY.noTemplate}</span>
          </Button>
        </li>
        {templates.map((template) => (
          <li key={template.id}>
            <Button
              variant="ghost"
              className={styles.template}
              aria-pressed={value.templateId === template.id}
              onClick={() => pickTemplate(template)}
            >
              {template.recommended && <span className={styles.badge}>{COPY.recommended}</span>}
              <span className={styles.templateName}>{template.label}</span>
              <span className={styles.muted}>
                {`${durationLabel(template.durationSeconds)} · ${COPY.perScene(template.secondsPerScene)}`}
              </span>
              <span className={styles.muted}>{template.description}</span>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
