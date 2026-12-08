import { useEffect, useState } from 'react';
import projectStyles from '../../styles/StudioProject.module.css';
import EtapaVozEntrega from '../EtapaVozEntrega';
import MusicPicker from '../MusicPicker';
import VoicePicker from '../VoicePicker';
import AiMusicPanel from './AiMusicPanel';
import AiNarrationPanel from './AiNarrationPanel';
import LinkedAudioCard, { useProjectAudioTrack } from './LinkedAudioCard';
import type { StudioSectionProps } from './studioSectionTypes';

const COPY = {
  quick: 'Modo rápido',
  quickLinked: 'Modo rápido (la pista del taller tiene prioridad al renderizar)',
};

/**
 * Voz y música: the audio workshop track that voices the video and, folded
 * below, the quick mode (catalog voice or own narration, ElevenLabs voices,
 * the agent's voice handoff, and chosen or generated music).
 */
export default function SoundSection(props: StudioSectionProps) {
  const { audioTrackId } = useProjectAudioTrack(props.projectId);
  const [open, setOpen] = useState(!audioTrackId);
  useEffect(() => setOpen(!audioTrackId), [audioTrackId]);

  return (
    <>
      <LinkedAudioCard projectId={props.projectId} />
      <details
        className={projectStyles.quickDraft}
        open={open}
        onToggle={event => setOpen((event.currentTarget as HTMLDetailsElement).open)}
      >
        <summary>{audioTrackId ? COPY.quickLinked : COPY.quick}</summary>
        <div className={projectStyles.quickDraftBody}>
          <VoicePicker
            audioOptions={props.musicOptions}
            enabled={props.voiceEnabled}
            narrationAssetId={props.narrationAssetId}
            onEnabledChange={props.onVoiceEnabledChange}
            onNarrationChange={props.onNarrationChange}
            onVoiceChange={props.onVoiceChange}
            voiceId={props.voiceId}
          />
          <AiNarrationPanel
            audioOptions={props.musicOptions}
            onNarrationReady={assetId => {
              props.onVoiceEnabledChange(true);
              props.onNarrationChange(assetId);
            }}
            scriptText={props.scriptText}
          />
          <EtapaVozEntrega
            busy={props.agentBusy}
            onCompleted={props.onVoiceCompleted}
            progress={props.progress}
            projectId={props.projectId}
          />
          <MusicPicker onChange={props.onMusicChange} options={props.musicOptions} value={props.musicAssetId} />
          <AiMusicPanel onMusicReady={props.onMusicChange} />
        </div>
      </details>
    </>
  );
}
