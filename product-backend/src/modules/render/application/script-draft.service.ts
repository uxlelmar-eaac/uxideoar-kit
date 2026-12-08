import {
  BadGatewayException,
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  ScriptDraftRuleViolationError,
  assertScriptDraftRequest,
  buildScriptPrompt,
  buildAnglesPrompt,
  describeScriptDraft,
  normalizeScriptDraft,
  parseAngles,
  type ScriptDraft,
  type ScriptDraftNotice,
  type ScriptDraftRequest,
  type ScriptPrompt,
} from '../domain/script-draft';
import { AiConnectionService } from '../../ai/application/ai-connection.service';
import { StyleCatalogService } from '../../styles/application/style-catalog.service';
import { citationsIn } from '../../creative/domain/creative-guidance';
import { ScriptContextResolver } from './script-context.resolver';
import {
  OpenAiCompatibleScriptEngine,
  SCRIPT_ENGINE_FACTORY,
  ScriptEngineRequestError,
  ScriptEngineUnavailableError,
  type ScriptEngineFactory,
} from '../infrastructure/openai-compatible.script-engine';

/** Who is asking: drafting always runs on this user's own provider. */
export interface ScriptDraftActor {
  readonly id: number;
}

/** Told about each engine of the chain as it is tried, for live progress. */
export interface EngineAttemptObserver {
  attempt(model: string, baseUrl: string): void;
  failed(reason: string): void;
}

const USER_ENGINE_TIMEOUT_MS = 45_000;

const NO_CONNECTION_MESSAGE =
  'Conecta un proveedor en Conexiones de IA para que el estudio pueda redactar.';

const defaultEngineFactory: ScriptEngineFactory = config =>
  new OpenAiCompatibleScriptEngine(config);

/**
 * Turns a topic into a narrated script. The engine is a port: this service
 * validates, prompts, cleans the answer and never talks to a provider itself.
 */
@Injectable()
export class ScriptDraftService {
  private readonly logger = new Logger(ScriptDraftService.name);
  private readonly engineFactory: ScriptEngineFactory;

  constructor(
    private readonly aiConnections: AiConnectionService,
    private readonly styles: StyleCatalogService,
    @Optional()
    @Inject(SCRIPT_ENGINE_FACTORY)
    engineFactory?: ScriptEngineFactory,
    @Optional()
    @Inject(ScriptContextResolver)
    private readonly context: ScriptContextResolver | null = null,
  ) {
    this.engineFactory = engineFactory ?? defaultEngineFactory;
  }

  /**
   * The platform has no engine of its own: without a working user key, drafting
   * stops. When the subscription in the script slot fails (session, quota,
   * timeout), the user's API key behind it answers instead.
   */
  private async runEngine(
    prompt: ScriptPrompt,
    actor?: ScriptDraftActor,
    observer?: EngineAttemptObserver,
  ): Promise<{
    raw: string;
    notice: ScriptDraftNotice | null;
    baseUrl: string;
  }> {
    if (!actor) {
      throw new ScriptEngineUnavailableError(NO_CONNECTION_MESSAGE);
    }
    const chain = await this.aiConnections
      .scriptCredentialChain(actor.id)
      .catch(() => []);
    if (chain.length === 0) {
      throw new ScriptEngineUnavailableError(NO_CONNECTION_MESSAGE);
    }
    for (const [index, credentials] of chain.entries()) {
      const { fallbackFromSubscription, ...config } = credentials;
      observer?.attempt(config.model, config.baseUrl);
      try {
        const raw = await this.engineFactory({
          ...config,
          timeoutMs: config.timeoutMs ?? USER_ENGINE_TIMEOUT_MS,
        }).draft(prompt);
        return {
          raw,
          notice: fallbackFromSubscription ? 'subscription_fallback' : null,
          baseUrl: config.baseUrl,
        };
      } catch (error) {
        observer?.failed(
          error instanceof Error ? error.message : String(error),
        );
        const engineFailed =
          error instanceof ScriptEngineRequestError ||
          error instanceof ScriptEngineUnavailableError;
        if (!engineFailed || index === chain.length - 1) {
          throw error;
        }
        this.logger.warn(
          `Script engine ${index + 1}/${chain.length} failed for user ${actor.id}, trying the next one: ${error.message}`,
        );
      }
    }
    throw new ScriptEngineUnavailableError(NO_CONNECTION_MESSAGE);
  }

  async draft(
    request: ScriptDraftRequest,
    actor?: ScriptDraftActor,
  ): Promise<ScriptDraft> {
    try {
      const project =
        request.projectId && actor && this.context
          ? await this.context.resolve(actor.id, request.projectId)
          : null;
      const normalized = assertScriptDraftRequest({
        ...request,
        // Studio projects without a template keep the agent's former 60 s.
        durationSeconds:
          request.durationSeconds ??
          project?.durationSeconds ??
          (project ? 60 : undefined),
      });
      const styleSystemExtra = await this.styles.scriptExtraFor(
        normalized.styleId,
        actor?.id,
      );
      const { raw, notice } = await this.runEngine(
        buildScriptPrompt({
          ...normalized,
          ...(request.tone || !project ? {} : { tone: project.tone }),
          styleSystemExtra,
          guidance: project?.guidance,
          sources: project?.sourcesText,
        }),
        actor,
      );
      const draft = describeScriptDraft(
        normalizeScriptDraft(raw),
        request.tone || !project ? normalized.tone : project.tone,
      );
      const citations = project?.sources.length
        ? citationsIn(draft.scriptText, project.sources)
        : [];
      return {
        ...draft,
        ...(notice ? { notice } : {}),
        ...(citations.length ? { citations } : {}),
      };
    } catch (error) {
      if (error instanceof ScriptDraftRuleViolationError) {
        throw new BadRequestException({
          code: error.code,
          message: error.message,
        });
      }
      if (error instanceof ScriptEngineUnavailableError) {
        throw unavailable(error);
      }
      if (error instanceof ScriptEngineRequestError) {
        throw new BadGatewayException(error.message);
      }
      throw error;
    }
  }

  async angles(
    request: ScriptDraftRequest,
    actor?: ScriptDraftActor,
  ): Promise<{ angles: readonly [string, string, string] }> {
    try {
      const normalized = assertScriptDraftRequest(request);
      const styleSystemExtra = await this.styles.scriptExtraFor(
        normalized.styleId,
        actor?.id,
      );
      const { raw } = await this.runEngine(
        buildAnglesPrompt({ ...normalized, styleSystemExtra }),
        actor,
      );
      return { angles: parseAngles(raw) };
    } catch (error) {
      if (error instanceof ScriptDraftRuleViolationError) {
        throw new BadRequestException({
          code: error.code,
          message: error.message,
        });
      }
      if (error instanceof ScriptEngineUnavailableError) {
        throw unavailable(error);
      }
      if (error instanceof ScriptEngineRequestError) {
        throw new BadGatewayException(error.message);
      }
      throw error;
    }
  }

  /**
   * Script workshop call: any prompt on the user's chain, with the same HTTP
   * errors as `draft` (503 without a provider, 502 when every engine fails).
   */
  async complete(
    prompt: ScriptPrompt,
    actor?: ScriptDraftActor,
    observer?: EngineAttemptObserver,
  ): Promise<{ text: string; notice: ScriptDraftNotice | null }> {
    try {
      const { raw, notice } = await this.runEngine(prompt, actor, observer);
      return { text: raw.trim(), notice };
    } catch (error) {
      if (error instanceof ScriptEngineUnavailableError) {
        throw unavailable(error);
      }
      if (error instanceof ScriptEngineRequestError) {
        throw new BadGatewayException(error.message);
      }
      throw error;
    }
  }

  /**
   * LLM brief from research markdown when the user has a working provider.
   * Returns null when the engine is missing or the call fails (caller keeps extract).
   */
  async synthesizeResearch(
    prompt: { system: string; user: string },
    actor?: ScriptDraftActor,
  ): Promise<string | null> {
    return (await this.completeResearch(prompt, actor))?.text ?? null;
  }

  /**
   * Research workshop call: the answer plus the endpoint that gave it, so the
   * caller can tell a model on the user's own machine from a hosted one.
   * Null when the user has no working model or the call fails.
   */
  async completeResearch(
    prompt: { system: string; user: string },
    actor?: ScriptDraftActor,
    observer?: EngineAttemptObserver,
  ): Promise<{ text: string; baseUrl: string } | null> {
    try {
      const { raw, baseUrl } = await this.runEngine(prompt, actor, observer);
      const text = raw.trim();
      return text.length > 0 ? { text, baseUrl } : null;
    } catch {
      return null;
    }
  }
}

function unavailable(
  error: ScriptEngineUnavailableError,
): ServiceUnavailableException {
  return new ServiceUnavailableException({
    code: error.code,
    message: error.message,
    details: { code: error.code },
  });
}
