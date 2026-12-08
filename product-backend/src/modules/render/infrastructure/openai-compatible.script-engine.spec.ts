import {
  OpenAiCompatibleScriptEngine,
  ScriptEngineRequestError,
} from './openai-compatible.script-engine';

const prompt = { system: 'eres guionista', user: 'Tema: sol' };

const config = {
  baseUrl: 'https://api.ejemplo.mx/v1',
  apiKey: 'llave-de-prueba',
  model: 'modelo-de-prueba',
  timeoutMs: 5_000,
};

const responseWith = (content: string, ok = true, status = 200) =>
  ({
    ok,
    status,
    json: async () => ({ choices: [{ message: { content } }] }),
    text: async () => content,
  }) as unknown as Response;

describe('OpenAiCompatibleScriptEngine', () => {
  it('sends the prompt as a chat completion and returns the text', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const engine = new OpenAiCompatibleScriptEngine(
      config,
      async (url, init) => {
        calls.push({ url: String(url), init: init as RequestInit });
        return responseWith('Guion de prueba.');
      },
    );

    await expect(engine.draft(prompt)).resolves.toBe('Guion de prueba.');
    expect(calls[0].url).toBe('https://api.ejemplo.mx/v1/chat/completions');
    expect(
      (calls[0].init.headers as Record<string, string>).Authorization,
    ).toBe('Bearer llave-de-prueba');
    expect(JSON.parse(String(calls[0].init.body))).toMatchObject({
      model: 'modelo-de-prueba',
      messages: [
        { role: 'system', content: 'eres guionista' },
        { role: 'user', content: 'Tema: sol' },
      ],
    });
  });

  it('names itself after the model and host', () => {
    expect(new OpenAiCompatibleScriptEngine(config).id).toBe(
      'modelo-de-prueba · api.ejemplo.mx',
    );
  });

  it('reports an upstream error with its status', async () => {
    const engine = new OpenAiCompatibleScriptEngine(config, () =>
      Promise.resolve(responseWith('cuota agotada', false, 429)),
    );
    await expect(engine.draft(prompt)).rejects.toThrow(/429/);
    await expect(engine.draft(prompt)).rejects.toBeInstanceOf(
      ScriptEngineRequestError,
    );
  });

  it('rejects an empty answer', async () => {
    const engine = new OpenAiCompatibleScriptEngine(config, async () =>
      responseWith('   '),
    );
    await expect(engine.draft(prompt)).rejects.toThrow(/no devolvió texto/);
  });

  it('wraps a network failure', async () => {
    const engine = new OpenAiCompatibleScriptEngine(config, () =>
      Promise.reject(new Error('ECONNREFUSED')),
    );
    await expect(engine.draft(prompt)).rejects.toThrow(/ECONNREFUSED/);
  });
});
