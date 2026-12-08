import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CloneVoiceDto } from './ai-audio.controller';

const errorsFor = async (body: Record<string, unknown>) =>
  (await validate(plainToInstance(CloneVoiceDto, body))).map((error) => error.property);

describe('CloneVoiceDto', () => {
  const base = { name: 'Mi voz', assetIds: [1] };

  it('refuses a clone without confirmed speaker consent', async () => {
    expect(await errorsFor(base)).toContain('consentConfirmed');
    expect(await errorsFor({ ...base, consentConfirmed: false })).toContain('consentConfirmed');
    expect(await errorsFor({ ...base, consentConfirmed: 'true' })).toContain('consentConfirmed');
  });

  it('accepts a clone with consent confirmed', async () => {
    expect(await errorsFor({ ...base, consentConfirmed: true })).toEqual([]);
  });
});
