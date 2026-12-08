import type { ScriptPrompt } from '../domain/script-draft';

/** Builds the engine for one user's connection. Swappable in tests. */
export const SCRIPT_ENGINE_FACTORY = 'SCRIPT_ENGINE_FACTORY';

/** Port of the drafting engine, so the service never knows which model answered. */
export interface ScriptEngine {
  /** Human readable origin, shown when a draft fails. */
  readonly id: string;
  draft(prompt: ScriptPrompt): Promise<string>;
}

export interface ScriptEngineConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
}

export type ScriptEngineFactory = (config: ScriptEngineConfig) => ScriptEngine;

/** The user has no working provider: the studio still renders, it just cannot draft. */
export class ScriptEngineUnavailableError extends Error {
  constructor(
    message: string,
    readonly code = 'ai_connection_required',
  ) {
    super(message);
    this.name = 'ScriptEngineUnavailableError';
  }
}

/** The provider answered, but not with a usable script. */
export class ScriptEngineRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ScriptEngineRequestError';
  }
}

interface ChatCompletionPayload {
  choices?: Array<{ message?: { content?: string } }>;
}

/**
 * Works with any provider that speaks the OpenAI chat-completions shape:
 * xAI, OpenAI, OpenRouter, Groq or a local llama.cpp/ollama server.
 */
export class OpenAiCompatibleScriptEngine implements ScriptEngine {
  readonly id: string;

  constructor(
    private readonly config: ScriptEngineConfig,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    this.id = `${config.model} · ${OpenAiCompatibleScriptEngine.hostOf(config.baseUrl)}`;
  }

  private static hostOf(baseUrl: string): string {
    try {
      return new URL(baseUrl).host;
    } catch {
      return baseUrl;
    }
  }

  async draft(prompt: ScriptPrompt): Promise<string> {
    let response: Response;
    try {
      response = await this.fetchImpl(
        `${this.config.baseUrl}/chat/completions`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.config.apiKey}`,
          },
          body: JSON.stringify({
            model: this.config.model,
            temperature: 0.7,
            messages: [
              { role: 'system', content: prompt.system },
              { role: 'user', content: prompt.user },
            ],
          }),
          signal: AbortSignal.timeout(this.config.timeoutMs),
        },
      );
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new ScriptEngineRequestError(
        `No se pudo hablar con el motor de guion: ${reason}`,
      );
    }

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new ScriptEngineRequestError(
        `El motor de guion respondió ${response.status}${detail ? `: ${detail.slice(0, 200)}` : ''}`,
      );
    }

    const payload = (await response
      .json()
      .catch(() => ({}))) as ChatCompletionPayload;
    const content = payload.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || content.trim().length === 0) {
      throw new ScriptEngineRequestError(
        'El motor de guion no devolvió texto.',
      );
    }
    return content;
  }
}
