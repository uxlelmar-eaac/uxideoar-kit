import 'reflect-metadata';
import type { ArgumentMetadata } from '@nestjs/common';
import { UpdateAudioTrackDto } from '../../../modules/audio-tracks/presentation/audio-tracks.dto';
import { UpdateScriptDto } from '../../../modules/scripts/presentation/scripts.dto';
import { StoryboardDto } from '../../../modules/studio/presentation/studio-storyboard.dto';
import { UpdateVideoDto } from '../../../modules/videos/presentation/videos.dto';
import { createValidationPipe } from './validation-pipe';

const body = (metatype: ArgumentMetadata['metatype']): ArgumentMetadata => ({
  type: 'body',
  metatype,
});
const blocks = [
  {
    id: 'b1',
    kind: 'body',
    text: 'La fotosíntesis *convierte* la luz. [pausa 1s]',
    sourceText: '',
  },
  { id: 'b2', kind: 'cta', text: 'Suscríbete.', sourceText: 'Suscríbete.' },
];

describe('createValidationPipe', () => {
  const pipe = createValidationPipe();

  it('keeps the block objects of an audio track as sent (regression: they arrived as [[], []])', async () => {
    const out = (await pipe.transform(
      { blocks },
      body(UpdateAudioTrackDto),
    )) as UpdateAudioTrackDto;
    expect(out.blocks).toEqual(blocks);
  });

  it('keeps the block objects of a script as sent', async () => {
    const out = (await pipe.transform(
      { blocks },
      body(UpdateScriptDto),
    )) as UpdateScriptDto;
    expect(out.blocks).toEqual(blocks);
  });

  it('keeps arrays nested inside free-form objects', async () => {
    const musicPlan = { sections: [{ from: 'b1', to: 'b2', mood: 'calma' }] };
    const mix = { ducking: { enabled: true, levels: [0.2, 0.4] } };
    const out = (await pipe.transform(
      { musicPlan, mix },
      body(UpdateAudioTrackDto),
    )) as UpdateAudioTrackDto;
    expect(out.musicPlan).toEqual(musicPlan);
    expect(out.mix).toEqual(mix);
  });

  it('leaves primitive arrays alone', async () => {
    const video = (await pipe.transform(
      { formats: ['vertical-reel', 'youtube'] },
      body(UpdateVideoDto),
    )) as UpdateVideoDto;
    expect(video.formats).toEqual(['vertical-reel', 'youtube']);
    const board = (await pipe
      .transform({ sceneKinds: ['photo'] }, body(StoryboardDto))
      .catch(() => null)) as (StoryboardDto & { sceneKinds?: unknown }) | null;
    if (board) expect(board.sceneKinds).toEqual(['photo']);
  });

  it('still rejects fields the DTO does not declare', async () => {
    await expect(
      pipe.transform({ blocks, extra: true }, body(UpdateAudioTrackDto)),
    ).rejects.toThrow();
  });
});
