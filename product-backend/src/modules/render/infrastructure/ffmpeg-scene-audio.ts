/**
 * Audio half of the scene graph: narration, looping music, and the music
 * ducked under the voice unless the job turns ducking off.
 */
export const sceneAudioGraph = (params: {
  narrationIndex: number;
  musicIndex: number;
  musicVolume: number;
  ducking?: boolean | null;
}): { filters: string[]; mapArgs: string[]; hasAudio: boolean } => {
  const { narrationIndex, musicIndex, musicVolume } = params;
  const filters: string[] = [];
  if (narrationIndex >= 0 && musicIndex >= 0) {
    filters.push(`[${narrationIndex}:a]volume=1.0[nar]`);
    filters.push(`[${musicIndex}:a]volume=${musicVolume}[mus]`);
    if (params.ducking === false) {
      filters.push('[nar][mus]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[aout]');
    } else {
      filters.push('[mus][nar]sidechaincompress=threshold=0.05:ratio=8:attack=20:release=250[ducked]');
      filters.push('[nar][ducked]amix=inputs=2:duration=first:dropout_transition=0[aout]');
    }
  } else if (musicIndex >= 0) {
    filters.push(`[${musicIndex}:a]volume=${musicVolume}[aout]`);
  }
  const hasAudio = narrationIndex >= 0 || musicIndex >= 0;
  const mapArgs =
    narrationIndex >= 0 && musicIndex < 0
      ? ['-map', `${narrationIndex}:a`]
      : hasAudio
        ? ['-map', '[aout]']
        : [];
  return { filters, mapArgs, hasAudio };
};
