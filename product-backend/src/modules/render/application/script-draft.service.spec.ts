import {
  BadGatewayException,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ScriptDraftService } from './script-draft.service';
import {
  ScriptEngineRequestError,
  ScriptEngineUnavailableError,
  type ScriptEngine,
  type ScriptEngineConfig,
} from '../infrastructure/openai-compatible.script-engine';

const engineReturning = (answer: string | Error): ScriptEngine => ({
  id: 'motor-de-prueba',
  draft: () =>
    answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer),
});

const userKey = {
  apiKey: 'llave-del-usuario',
  baseUrl: 'https://api.ejemplo.mx/v1',
  model: 'modelo-del-usuario',
};

const withKey = { scriptCredentialChain: jest.fn().mockResolvedValue([userKey]) };
const noConnections = { scriptCredentialChain: jest.fn().mockResolvedValue([]) };
const stylesStub = {
  scriptExtraFor: jest.fn().mockResolvedValue(''),
};
const actor = { id: 7 };

const serviceWith = (answer: string | Error) =>
  new ScriptDraftService(withKey as never, stylesStub as never, () =>
    engineReturning(answer),
  );

describe('ScriptDraftService', () => {
  it('returns the cleaned script with its metrics', async () => {
    const service = serviceWith(
      '```\n# Guion\n\nHola a todos. Esto es **un guion**.\n```',
    );
    await expect(
      service.draft({ topic: 'reciclar', durationSeconds: 30 }, actor),
    ).resolves.toEqual({
      scriptText: 'Hola a todos. Esto es un guion.',
      wordCount: 7,
      estimatedSeconds: 3,
      tone: 'didactico',
    });
  });

  it('sends the prompt to an engine built from the user key', async () => {
    const received: string[] = [];
    const configs: ScriptEngineConfig[] = [];
    const service = new ScriptDraftService(
      withKey as never,
      stylesStub as never,
      config => {
        configs.push(config);
        return {
          id: 'grabador',
          draft: async prompt => {
            received.push(prompt.user);
            return 'Listo.';
          },
        };
      },
    );

    await service.draft(
      { topic: 'tu primera huerta', tone: 'directo', durationSeconds: 60 },
      actor,
    );
    expect(configs[0]).toMatchObject(userKey);
    expect(received[0]).toContain('Tema: tu primera huerta');
    expect(received[0]).toContain('60 segundos');
  });

  it('maps a rule violation to 400 with its code', async () => {
    const service = serviceWith('no importa');
    await expect(service.draft({ topic: 'x' }, actor)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('asks for a connection when the user has no working key', async () => {
    const factory = jest.fn();
    const service = new ScriptDraftService(
      noConnections as never,
      stylesStub as never,
      factory,
    );
    const failure = service.draft({ topic: 'arte' }, actor);
    await expect(failure).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(failure).rejects.toMatchObject({
      response: { code: 'ai_connection_required' },
    });
    await expect(service.draft({ topic: 'arte' })).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(factory).not.toHaveBeenCalled();
  });

  it('maps an unavailable engine to 503', async () => {
    const service = serviceWith(new ScriptEngineUnavailableError('sin motor'));
    await expect(service.draft({ topic: 'arte' }, actor)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('maps an upstream failure to 502', async () => {
    const service = serviceWith(new ScriptEngineRequestError('respondió 429'));
    await expect(service.draft({ topic: 'arte' }, actor)).rejects.toBeInstanceOf(
      BadGatewayException,
    );
  });

  it('keeps the research extract when there is no key', async () => {
    const service = new ScriptDraftService(
      noConnections as never,
      stylesStub as never,
    );
    await expect(
      service.synthesizeResearch({ system: 's', user: 'u' }, actor),
    ).resolves.toBeNull();
  });

  describe('when the subscription fails', () => {
    const subscription = { ...userKey, apiKey: 'token-agente', timeoutMs: 180_000 };
    const backup = { ...userKey, apiKey: 'llave-respaldo', fallbackFromSubscription: true };
    const chainOf = (...entries: object[]) => ({
      scriptCredentialChain: jest.fn().mockResolvedValue(entries),
    });

    it('drafts with the API key and says so', async () => {
      const used: string[] = [];
      const service = new ScriptDraftService(
        chainOf(subscription, backup) as never,
        stylesStub as never,
        config => {
          used.push(config.apiKey);
          return engineReturning(
            config.apiKey === 'token-agente'
              ? new ScriptEngineRequestError('quota exceeded')
              : 'Guion de respaldo.',
          );
        },
      );

      const draft = await service.draft({ topic: 'reciclar' }, actor);

      expect(used).toEqual(['token-agente', 'llave-respaldo']);
      expect(draft).toMatchObject({ scriptText: 'Guion de respaldo.', notice: 'subscription_fallback' });
    });

    it('has no notice when the subscription answers', async () => {
      const service = new ScriptDraftService(
        chainOf(subscription, backup) as never,
        stylesStub as never,
        () => engineReturning('Guion.'),
      );

      await expect(service.draft({ topic: 'reciclar' }, actor)).resolves.not.toHaveProperty('notice');
    });

    it('reports the last failure when every engine fails', async () => {
      const service = new ScriptDraftService(
        chainOf(subscription, backup) as never,
        stylesStub as never,
        () => engineReturning(new ScriptEngineRequestError('down')),
      );

      await expect(service.draft({ topic: 'reciclar' }, actor)).rejects.toBeInstanceOf(
        BadGatewayException,
      );
    });
  });
});
