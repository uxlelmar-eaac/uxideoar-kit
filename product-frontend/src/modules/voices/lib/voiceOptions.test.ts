import { describe, expect, it } from 'vitest';
import type { VoiceProfile } from '../api/voice-library.api';
import {
  describeAdjustments,
  isNarrationVoice,
  narrationVoiceLabel,
  narrationVoiceOptions,
  voiceOrigin,
} from './voiceOptions';

const profile = (patch: Partial<VoiceProfile>): VoiceProfile => ({
  id: 'a1',
  ref: 'lib:a1',
  name: 'Mi voz',
  engine: 'clone',
  baseVoiceId: null,
  referenceSeconds: 9,
  consentAt: '2026-11-19T00:00:00Z',
  createdAt: '2026-11-19T00:00:00Z',
  updatedAt: '2026-11-19T00:00:00Z',
  pitchSemitones: 0,
  speed: 1,
  timbreSemitones: 0,
  ...patch,
});

describe('voiceOptions', () => {
  it('accepts catalog voices and library references only', () => {
    expect(isNarrationVoice('es-MX-DaliaNeural')).toBe(true);
    expect(isNarrationVoice('lib:123')).toBe(true);
    expect(isNarrationVoice('eleven-abc')).toBe(false);
    expect(isNarrationVoice(null)).toBe(false);
  });

  it('lists the catalog first and then the saved voices', () => {
    const options = narrationVoiceOptions([profile({}), profile({ id: 'b2', ref: 'lib:b2', name: 'Dalia aguda', engine: 'edge', baseVoiceId: 'es-MX-DaliaNeural' })]);
    expect(options.map((option) => option.value)).toEqual([
      'es-MX-DaliaNeural',
      'es-MX-JorgeNeural',
      'es-ES-ElviraNeural',
      'es-ES-AlvaroNeural',
      'lib:a1',
      'lib:b2',
    ]);
    expect(options[4].label).toBe('Mi voz · clonada');
    expect(options[5].label).toBe('Dalia aguda · mi biblioteca');
  });

  it('keeps a deleted library voice visible instead of hiding the current value', () => {
    const options = narrationVoiceOptions([], 'lib:gone');
    expect(options.at(-1)).toEqual({ value: 'lib:gone', label: 'Voz de la biblioteca (borrada)' });
  });

  it('labels catalog and library references', () => {
    expect(narrationVoiceLabel('es-ES-AlvaroNeural', [])).toBe('Álvaro (España)');
    expect(narrationVoiceLabel('lib:a1', [profile({})])).toBe('Mi voz · clonada');
    expect(narrationVoiceLabel(undefined, [])).toBe('Dalia (México)');
  });

  it('summarizes the adjustments in Spanish', () => {
    expect(describeAdjustments({ pitchSemitones: -3, speed: 1.2, timbreSemitones: 0 })).toBe(
      'más grave (-3 st), más rápida (1.20×)',
    );
    expect(describeAdjustments({ pitchSemitones: 2, speed: 0.8, timbreSemitones: -1 })).toBe(
      'más aguda (+2 st), más lenta (0.80×), timbre -1',
    );
    expect(describeAdjustments({ pitchSemitones: 0, speed: 1, timbreSemitones: 0 })).toBe('');
  });

  it('says where a saved voice comes from', () => {
    expect(voiceOrigin(profile({}))).toBe('Clonada en local');
    expect(voiceOrigin(profile({ engine: 'edge', baseVoiceId: 'es-ES-ElviraNeural' }))).toBe('Basada en Elvira (España)');
  });
});
