import { classicSubtitles } from './render-subtitles';
import type { CreateRenderJobCommand } from '../application/render-job.command';
import {
  applyStudioDefaults,
  coverTitleOf,
  withoutCitations,
  type DefaultKit,
} from './studio-render-defaults';

const command: CreateRenderJobCommand = {
  organizationId: null,
  templateId: 'explainer-horizontal',
  scriptText: 'Hola [1].\n\nAdiós.',
  voiceEnabled: true,
  scenes: [{ text: 'Hola [1].' }, { text: 'Medio' }, { text: 'Adiós.' }],
};
const kit: DefaultKit = {
  logoAssetId: 7,
  logoPosition: 'top-right',
  logoOpacity: 0.9,
  logoScale: 0.12,
  introAssetId: null,
  outroAssetId: null,
  primaryColor: '#112233',
  accentColor: '#ffcc00',
  fontFamily: null,
  defaultVoiceId: 'es-MX-JorgeNeural',
};
const none = {
  kit: null,
  presenter: null,
  gpuAvatar: false,
  projectTitle: 'Mi curso',
  presenterNarrationAssetId: null,
};

describe('studio render defaults', () => {
  it('strips citation marks from what is narrated', () => {
    const clean = withoutCitations(command);
    expect(clean.scriptText).toBe('Hola.\n\nAdiós.');
    expect(clean.scenes?.[0].text).toBe('Hola.');
  });

  it('applies the default kit: brand, subtitle style, cover title and voice', () => {
    const subtitles = classicSubtitles();
    const out = applyStudioDefaults(command, { ...none, kit, subtitles });
    expect(out.finish?.brand).toMatchObject({
      logoAssetId: 7,
      primaryColor: '#112233',
    });
    expect(out.finish?.captionStyle).toBe(subtitles);
    expect(out.finish?.cover?.title).toBe('Mi curso');
    expect(out.voiceId).toBe('es-MX-JorgeNeural');
  });

  it('keeps what the request sets', () => {
    const out = applyStudioDefaults(
      { ...command, voiceId: 'es-ES-AlvaroNeural' },
      { ...none, kit },
    );
    expect(out.voiceId).toBe('es-ES-AlvaroNeural');
  });

  it('opens and closes with the presenter: talking head with GPU, still without', () => {
    const presenter = {
      voiceProvider: 'edge',
      voiceId: 'es-MX-DaliaNeural',
      portraitAssetId: 9,
    };
    const gpu = applyStudioDefaults(command, {
      ...none,
      presenter,
      gpuAvatar: true,
    });
    expect(gpu.voiceId).toBe('es-MX-DaliaNeural');
    expect(gpu.scenes?.map(scene => scene.kind)).toEqual([
      'avatar',
      undefined,
      'avatar',
    ]);
    const still = applyStudioDefaults(command, { ...none, presenter });
    expect(still.scenes?.map(scene => scene.backgroundId)).toEqual([
      9,
      undefined,
      9,
    ]);
  });

  it('uses the cloned voice narration of an ElevenLabs presenter', () => {
    const presenter = {
      voiceProvider: 'elevenlabs',
      voiceId: 'abcDEF123456',
      portraitAssetId: null,
    };
    const out = applyStudioDefaults(command, {
      ...none,
      presenter,
      presenterNarrationAssetId: 44,
    });
    expect(out.narrationAssetId).toBe(44);
  });
});

describe('coverTitleOf', () => {
  it('cuts a long project title on a word boundary', () => {
    const title =
      'Promo de 10 segundos de uxcupar.com: el juego de las sillas ahora es en línea, gratis y sin descargas';
    const cover = coverTitleOf(title);
    expect(cover.endsWith('en línea…')).toBe(true);
    expect(cover.length).toBeLessThanOrEqual(81);
    expect(coverTitleOf(' Corto ')).toBe('Corto');
  });
});
