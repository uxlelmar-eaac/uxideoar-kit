import { useEffect, useRef } from 'react';
import { useBrandKits } from '@/modules/video/hooks/useVideo';
import type { NarrationVoiceId } from '@/modules/studio/components/VoicePicker';
import { isNarrationVoice } from '@/modules/voices/lib/voiceOptions';
import { useCreativeCatalog, useProjectCreative } from './useCreative';

/**
 * Once per project: the template sets the script length and the default brand
 * kit sets the narration voice. Later changes by the user win.
 */
export function useCreativeDefaults(
  projectId: string | null,
  apply: { setDurationSeconds: (seconds: number) => void; setVoiceId: (id: NarrationVoiceId) => void },
): void {
  const creative = useProjectCreative(projectId);
  const catalog = useCreativeCatalog();
  const kits = useBrandKits();
  const appliedFor = useRef<string | null>(null);
  const { setDurationSeconds, setVoiceId } = apply;

  useEffect(() => {
    const templates = catalog.data?.templates;
    if (!projectId || appliedFor.current === projectId || !creative.data) return;
    if (!Array.isArray(templates) || !Array.isArray(kits.data)) return;
    appliedFor.current = projectId;
    const template = templates.find((item) => item.id === creative.data.templateId);
    if (template) setDurationSeconds(template.durationSeconds);
    const kit = kits.data.find((item) => item.isDefault);
    if (isNarrationVoice(kit?.defaultVoiceId)) setVoiceId(kit.defaultVoiceId);
  }, [projectId, creative.data, catalog.data, kits.data, setDurationSeconds, setVoiceId]);
}
