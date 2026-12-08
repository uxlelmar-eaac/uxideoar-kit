'use client';

import { Button, Select } from '@/common/ui';
import { useState } from 'react';
import { VERTEX_LOCATIONS } from '../api/ai-connections.api';
import { useAiOAuthProjectsQuery } from '../hooks/useAiConnections';
import { aiConnectionsCopy, aiFailureText } from '../i18n/aiConnections.es';
import styles from '../styles/AiConnections.module.css';

interface AiOAuthProjectPickerProps {
  providerId: string;
  isBusy: boolean;
  onSave: (projectId: string, location: string) => void;
}

/** After the Google sign-in: which project pays, and in which region Gemini runs. */
export default function AiOAuthProjectPicker({
  providerId,
  isBusy,
  onSave,
}: AiOAuthProjectPickerProps) {
  const projects = useAiOAuthProjectsQuery(providerId, true);
  const [projectId, setProjectId] = useState('');
  const [location, setLocation] = useState<string>('global');

  if (projects.isLoading) {
    return <p className={styles.hint}>{aiConnectionsCopy.projectsLoading}</p>;
  }
  if (projects.isError) {
    return (
      <p className={styles.hint}>
        {aiFailureText(projects.error, aiConnectionsCopy.errors.oauth_projects_failed)}
      </p>
    );
  }
  if ((projects.data ?? []).length === 0) {
    return <p className={styles.hint}>{aiConnectionsCopy.projectsEmpty}</p>;
  }

  return (
    <div className={styles.actions}>
      <Select
        className={styles.input}
        hideLabel
        label={aiConnectionsCopy.projectLabel}
        onChange={event => setProjectId(event.target.value)}
        options={(projects.data ?? []).map(project => ({
          value: project.projectId,
          label:
            project.name === project.projectId
              ? project.name
              : `${project.name} (${project.projectId})`,
        }))}
        placeholder={aiConnectionsCopy.projectPlaceholder}
        value={projectId}
      />
      <Select
        className={styles.input}
        hideLabel
        label={aiConnectionsCopy.locationLabel}
        onChange={event => setLocation(event.target.value)}
        options={VERTEX_LOCATIONS.map(region => ({ value: region, label: region }))}
        value={location}
      />
      <Button
        variant="primary"

        disabled={isBusy || projectId.length === 0}
        onClick={() => onSave(projectId, location)}
      >
        {aiConnectionsCopy.saveProject}
      </Button>
    </div>
  );
}
