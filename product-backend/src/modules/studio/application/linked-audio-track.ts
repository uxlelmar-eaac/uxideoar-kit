import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import type { StudioProjectService } from './studio-project.service';

/** The project's workshop track, once it is mixed: only then does it carry a voice. */
export async function readyAudioTrackId(
  prisma: PrismaService,
  ownerId: number,
  projectId: string,
): Promise<string | null> {
  const project = await prisma.studioProject.findFirst({
    where: { id: projectId, ownerId },
    select: { audioTrack: { select: { id: true, voiceAssetId: true } } },
  });
  return project?.audioTrack?.voiceAssetId ? project.audioTrack.id : null;
}

/**
 * The voice stage is done by a mixed workshop track: the stage gets its
 * artifact and the render later takes the track's stems.
 */
export async function useLinkedAudioTrack(
  deps: { projects: StudioProjectService; readyAudioTrackId?: () => Promise<string | null> },
  run: { ownerId: number; projectId: string; toolsRun: string[]; logs: string[] },
): Promise<boolean> {
  const trackId = await deps.readyAudioTrackId?.();
  if (!trackId) return false;
  await deps.projects.upsertArtifact(run.ownerId, run.projectId, {
    readyKey: 'narration.wav',
    kind: 'audio_track',
    textContent: trackId,
  });
  run.toolsRun.push('audio_track');
  run.logs.push('Voice: the linked voice and music track narrates the video.');
  return true;
}
