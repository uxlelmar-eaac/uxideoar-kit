import type { ScriptBlock } from '../../scripts/domain/script-blocks';
import {
  AudioTrackRuleError,
  DEFAULT_MIX,
  assertMix,
  assertMusicPlan,
  assertSfxSeconds,
  assertTrackBlocks,
  blocksFromScript,
  parseMix,
  scriptChanged,
  staleBlockIds,
  syncBlocksWithScript,
} from './audio-track';
import {
  edgeProsody,
  estimateNarrationMs,
  narrationForEngine,
  pauseMs,
  plainNarration,
} from './narration-markup';

const script = (texts: string[]): ScriptBlock[] =>
  texts.map((text, index) => ({
    id: `b${index + 1}`,
    kind: index === 0 ? 'hook' : index === texts.length - 1 ? 'cta' : 'body',
    text,
    factIds: [],
  }));

describe('audio track blocks', () => {
  it('copies only narratable script blocks and remembers their source text', () => {
    const blocks = blocksFromScript(script(['Hola.', '  ', 'Adiós.']));
    expect(blocks.map((block) => block.id)).toEqual(['b1', 'b3']);
    expect(blocks[0]).toMatchObject({ text: 'Hola.', sourceText: 'Hola.' });
  });

  it('flags blocks whose script text changed and keeps marks on untouched ones', () => {
    const track = blocksFromScript(script(['Uno.', 'Dos.', 'Tres.']));
    track[0] = { ...track[0], text: 'Uno. [pausa 1s]' };
    const edited = script(['Uno.', 'Dos cambiado.', 'Tres.']);
    expect(staleBlockIds(track, edited)).toEqual(['b2']);
    expect(scriptChanged(track, edited)).toBe(true);
    const synced = syncBlocksWithScript(track, edited);
    expect(synced[0].text).toBe('Uno. [pausa 1s]');
    expect(synced[1]).toMatchObject({ text: 'Dos cambiado.', sourceText: 'Dos cambiado.' });
    expect(scriptChanged(synced, edited)).toBe(false);
  });

  it('rejects duplicated block ids', () => {
    const block = { id: 'a', kind: 'hook', text: 'x', sourceText: 'x' };
    expect(() => assertTrackBlocks([block, block])).toThrow(AudioTrackRuleError);
  });
});

describe('mix, music plan and effects', () => {
  it('fills mix defaults and refuses values out of range', () => {
    expect(parseMix(null)).toEqual(DEFAULT_MIX);
    expect(assertMix({ musicGain: 0.4 }).musicGain).toBe(0.4);
    expect(() => assertMix({ voiceGain: 5 })).toThrow(AudioTrackRuleError);
  });

  it('refuses a plan with repeated section ids or tiny sections', () => {
    const section = { id: 's1', label: 'Intro', durationMs: 5000 };
    expect(() => assertMusicPlan({ sections: [section, section] })).toThrow(AudioTrackRuleError);
    expect(() => assertMusicPlan({ sections: [{ ...section, durationMs: 100 }] })).toThrow(AudioTrackRuleError);
  });

  it('accepts effects between half a second and the provider limit', () => {
    expect(assertSfxSeconds(null)).toBeNull();
    expect(assertSfxSeconds(1.25)).toBe(1.3);
    expect(() => assertSfxSeconds(60)).toThrow(AudioTrackRuleError);
  });
});

describe('narration marks', () => {
  const text = 'Mira esto. [pausa 1,5s] Es *enorme*. [pausa 200ms] Fin.';

  it('strips marks for what the listener hears', () => {
    expect(plainNarration(text)).toBe('Mira esto. Es enorme. Fin.');
    expect(pauseMs(text)).toBe(1700);
  });

  it('turns pauses into ElevenLabs breaks and stress into capitals', () => {
    expect(narrationForEngine(text, 'elevenlabs')).toBe(
      'Mira esto. <break time="1.5s" /> Es ENORME. <break time="0.2s" /> Fin.',
    );
  });

  it('gives edge-tts an ellipsis instead of SSML', () => {
    expect(narrationForEngine(text, 'edge')).toBe('Mira esto. … Es enorme. … Fin.');
  });

  it('caps pauses at three seconds and estimates reading time with them', () => {
    expect(pauseMs('[pausa 9s]')).toBe(3000);
    expect(estimateNarrationMs('uno dos tres cuatro cinco [pausa 1s]')).toBe(3000);
  });

  it('formats edge-tts prosody with signs', () => {
    expect(edgeProsody(1.1, -5)).toEqual({ rate: '+10%', pitch: '-5Hz' });
    expect(edgeProsody(1, 0)).toEqual({ rate: '+0%', pitch: '+0Hz' });
  });
});
