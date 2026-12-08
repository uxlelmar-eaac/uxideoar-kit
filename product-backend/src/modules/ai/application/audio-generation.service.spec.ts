import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import type { AssetService } from '../../assets/application/asset.service';
import type { AiConnectionRepository } from '../infrastructure/ai-connection.repository';
import type { ElevenLabsClient } from '../infrastructure/elevenlabs.client';
import type { SecretCipher } from '../infrastructure/secret-cipher';
import { AudioGenerationService } from './audio-generation.service';

const connected = { secretCipher: 'cipher', baseUrl: 'https://api.elevenlabs.io', status: 'VERIFIED' };

function build(row: object | null = connected) {
  const repository = { findForUser: jest.fn().mockResolvedValue(row) };
  const cipher = { decrypt: jest.fn().mockReturnValue('sk_key') };
  const assets = {
    store: jest.fn().mockResolvedValue({ id: 9, kind: 'audio' }),
    content: jest.fn(),
  };
  const client = {
    narrate: jest.fn().mockResolvedValue(Buffer.from('mp3')),
    cloneVoice: jest.fn().mockResolvedValue('voice-1'),
  };
  const service = new AudioGenerationService(
    repository as unknown as AiConnectionRepository,
    cipher as unknown as SecretCipher,
    assets as unknown as AssetService,
    client as unknown as ElevenLabsClient,
  );
  return { service, assets, client };
}

describe('AudioGenerationService', () => {
  it('asks to connect ElevenLabs when the user has no key', async () => {
    const { service } = build(null);
    await expect(service.narrate(1, 'v', 'Hola')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('stores the narration in the user library with the decrypted key', async () => {
    const { service, assets, client } = build();
    await expect(service.narrate(1, 'v', ' Hola mundo ')).resolves.toMatchObject({ id: 9 });
    expect(client.narrate).toHaveBeenCalledWith(
      { apiKey: 'sk_key', baseUrl: 'https://api.elevenlabs.io' },
      'v',
      'Hola mundo',
    );
    expect(assets.store.mock.calls[0][2]).toMatch(/\.mp3$/);
  });

  it('clones only from audio clips in the library', async () => {
    const { service, assets, client } = build();
    assets.content.mockResolvedValue({
      bytes: Buffer.from('png'),
      record: { kind: 'image', name: 'a.png', mimeType: 'image/png' },
    });
    await expect(service.cloneVoice(1, 'Mi voz', [3])).rejects.toBeInstanceOf(BadRequestException);
    expect(client.cloneVoice).not.toHaveBeenCalled();
  });
});
