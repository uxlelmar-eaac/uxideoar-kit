import { uploadAsset } from '@/modules/assets/api/assets.api';
import {
  chatStudioProject,
  upsertProjectArtifact,
  type AgentMessage,
} from '../api/studio-projects.api';

const AUDIO_NAME = /\.(wav|mp3|m4a|aac|ogg|opus|flac|webm)$/i;

export function isNarrationAudioFile(file: File): boolean {
  if (file.type.startsWith('audio/')) return true;
  return AUDIO_NAME.test(file.name);
}

/** Links user audio or schedules edge-tts, then resumes the agent. */
export async function completeVoiceStage(input: {
  projectId: string;
  mode: 'user' | 'edge-tts';
  file?: File;
}): Promise<{ messages: AgentMessage[]; toolsRun: string[] }> {
  if (input.mode === 'user') {
    if (!input.file) {
      throw new Error('Missing narration file.');
    }
    if (!isNarrationAudioFile(input.file)) {
      throw new Error('Audio file required.');
    }
    const asset = await uploadAsset(input.file);
    await upsertProjectArtifact(input.projectId, {
      readyKey: 'narration.wav',
      kind: 'voice',
      assetId: asset.id,
      textContent: 'user',
    });
    return chatStudioProject(input.projectId, 'Voz: usuario');
  }

  await upsertProjectArtifact(input.projectId, {
    readyKey: 'narration.wav',
    kind: 'voice_pending',
    textContent: 'edge-tts',
  });
  return chatStudioProject(input.projectId, 'Voz: edge-tts');
}
