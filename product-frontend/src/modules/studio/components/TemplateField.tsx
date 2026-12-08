import { Select } from '@/common/ui';
import styles from '../styles/StudioSettings.module.css';

export interface TemplateOption {
  id: string;
  name: string;
  description: string;
  frame: { width: number; height: number };
}

/** Template catalog. The description is the selected template's own text. */
export default function TemplateField({
  templates,
  templateId,
  onChange,
}: {
  templates: readonly TemplateOption[] | undefined;
  templateId: string;
  onChange: (templateId: string) => void;
}) {
  const selected = templates?.find(template => template.id === templateId);
  return (
    <>
      <Select
        className={styles.select}
        id="template"
        label="Plantilla"
        onChange={event => onChange(event.target.value)}
        options={
          templates === undefined
            ? [{ value: templateId, label: 'Cargando…' }]
            : templates.map(template => ({
                value: template.id,
                label: `${template.name} · ${template.frame.width}×${template.frame.height}`,
              }))
        }
        value={templateId}
      />
      {selected && <p className={styles.hint}>{selected.description}</p>}
    </>
  );
}
