import { NARRATION_VOICES } from './narrationCatalog';
import type { VoiceAdjustments, VoiceProfile } from '../api/voice-library.api';

export const LIBRARY_PREFIX = 'lib:';

export interface VoiceOption {
  value: string;
  label: string;
}

export const isLibraryVoice = (id: string | null | undefined): boolean =>
  typeof id === 'string' && id.startsWith(LIBRARY_PREFIX);

export const isCatalogVoice = (id: string | null | undefined): boolean =>
  NARRATION_VOICES.some((voice) => voice.id === id);

/** A catalog id or a saved voice of the library. */
export const isNarrationVoice = (id: string | null | undefined): id is string =>
  isCatalogVoice(id) || isLibraryVoice(id);

const signed = (value: number) => (value > 0 ? `+${value}` : String(value));

/** Short Spanish summary of the adjustments, or an empty string when the voice is untouched. */
export function describeAdjustments({ pitchSemitones, speed, timbreSemitones }: VoiceAdjustments): string {
  const parts: string[] = [];
  if (pitchSemitones !== 0) parts.push(`${pitchSemitones < 0 ? 'más grave' : 'más aguda'} (${signed(pitchSemitones)} st)`);
  if (speed !== 1) parts.push(`${speed > 1 ? 'más rápida' : 'más lenta'} (${speed.toFixed(2)}×)`);
  if (timbreSemitones !== 0) parts.push(`timbre ${signed(timbreSemitones)}`);
  return parts.join(', ');
}

const catalogLabel = (id: string | null): string | null =>
  NARRATION_VOICES.find((voice) => voice.id === id)?.label ?? null;

/** Where a saved voice comes from, e.g. `Clonada` or `Basada en Dalia (México)`. */
export function voiceOrigin(profile: VoiceProfile): string {
  if (profile.engine === 'clone') return 'Clonada en local';
  return `Basada en ${catalogLabel(profile.baseVoiceId) ?? 'una voz del catálogo'}`;
}

const libraryLabel = (profile: VoiceProfile) =>
  `${profile.name} · ${profile.engine === 'clone' ? 'clonada' : 'mi biblioteca'}`;

/** Catalog voices first, then the user's library; keeps an unknown current value visible. */
export function narrationVoiceOptions(library: readonly VoiceProfile[], current?: string | null): VoiceOption[] {
  const options: VoiceOption[] = [
    ...NARRATION_VOICES.map((voice) => ({ value: voice.id, label: voice.label })),
    ...library.map((profile) => ({ value: profile.ref, label: libraryLabel(profile) })),
  ];
  if (current && !options.some((option) => option.value === current)) {
    options.push({ value: current, label: isLibraryVoice(current) ? 'Voz de la biblioteca (borrada)' : current });
  }
  return options;
}

/** Human label for any stored voice reference. */
export function narrationVoiceLabel(id: string | null | undefined, library: readonly VoiceProfile[]): string {
  if (!id) return NARRATION_VOICES[0].label;
  const profile = library.find((item) => item.ref === id);
  if (profile) return libraryLabel(profile);
  return catalogLabel(id) ?? (isLibraryVoice(id) ? 'Voz de la biblioteca' : id);
}
