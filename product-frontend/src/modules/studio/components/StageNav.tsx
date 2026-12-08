import { HiCheck } from 'react-icons/hi2';
import type { StagesProgress } from '../api/styles.api';
import {
  studioSectionState,
  type StudioSection,
  type StudioSectionId,
} from '../lib/studioSections';
import styles from '../styles/StudioProject.module.css';

const STATE_LABEL = {
  done: 'Lista',
  current: 'En curso',
  upcoming: 'Pendiente',
} as const;

/** Numbered project steps; each one opens its section in the center column. */
export default function StageNav({
  sections,
  activeId,
  progress,
  onSelect,
}: {
  sections: readonly StudioSection[];
  activeId: StudioSectionId;
  progress: StagesProgress | null;
  onSelect: (id: StudioSectionId) => void;
}) {
  return (
    <nav aria-label="Etapas del proyecto" className={styles.stageNav}>
      <ol className={styles.stageList}>
        {sections.map((section, index) => {
          const state = studioSectionState(section, progress);
          const isActive = section.id === activeId;
          return (
            <li key={section.id}>
              <button
                aria-current={isActive ? 'step' : undefined}
                className={styles.stageButton}
                data-active={isActive}
                data-state={state}
                onClick={() => onSelect(section.id)}
                type="button"
              >
                <span aria-hidden className={styles.stageNumber}>
                  {state === 'done' ? <HiCheck /> : index + 1}
                </span>
                <span className={styles.stageText}>
                  <span className={styles.stageLabel}>{section.label}</span>
                  <span className={styles.stageState}>{STATE_LABEL[state]}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
