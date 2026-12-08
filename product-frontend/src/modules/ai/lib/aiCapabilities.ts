import type { AiProvider } from '../api/ai-connections.api';

/** What a connection can make in the studio. Each one has its own color on the page. */
export type AiCapability = 'text' | 'image' | 'video' | 'audio' | 'search';

/** Legend and frame order: the first capability is the outer frame. */
export const AI_CAPABILITY_ORDER: readonly AiCapability[] = ['text', 'image', 'video', 'audio', 'search'];

/** CSS token that paints each capability (semantic-color.css). */
export const AI_CAPABILITY_COLOR_TOKEN: Record<AiCapability, string> = {
  text: 'var(--capability-text)',
  image: 'var(--capability-image)',
  video: 'var(--capability-video)',
  audio: 'var(--capability-audio)',
  search: 'var(--capability-search)',
};

/**
 * Providers whose key or plan also paints or films. Mirrors the backend lists
 * IMAGE_PROVIDER_IDS, IMAGE_SUBSCRIPTION_IDS and VIDEO_PROVIDER_IDS
 * (ai/domain on the server). Claude's subscription stays text-only.
 */
const IMAGE_PROVIDER_IDS: ReadonlySet<string> = new Set([
  'grok',
  'openai',
  'gemini',
  'chatgpt-subscription',
  'grok-subscription',
  'antigravity-subscription',
]);
const VIDEO_PROVIDER_IDS: ReadonlySet<string> = new Set(['grok', 'gemini']);

export function aiCapabilitiesOf(provider: Pick<AiProvider, 'id' | 'capability'>): AiCapability[] {
  const declared = provider.capability ?? 'text';
  if (declared !== 'text') return [declared];
  const capabilities: AiCapability[] = ['text'];
  if (IMAGE_PROVIDER_IDS.has(provider.id)) capabilities.push('image');
  if (VIDEO_PROVIDER_IDS.has(provider.id)) capabilities.push('video');
  return capabilities;
}

/** Page sections, from the most capable connection to the most specific one. */
export type AiCapabilityGroup = 'visual' | 'text' | 'audio' | 'search';

export const AI_CAPABILITY_GROUP_ORDER: readonly AiCapabilityGroup[] = ['visual', 'text', 'audio', 'search'];

export function aiCapabilityGroupOf(provider: Pick<AiProvider, 'id' | 'capability'>): AiCapabilityGroup {
  const capabilities = aiCapabilitiesOf(provider);
  if (capabilities.includes('image') || capabilities.includes('video')) return 'visual';
  if (capabilities.includes('audio')) return 'audio';
  if (capabilities.includes('search')) return 'search';
  return 'text';
}

/** Inline custom properties that color a card's frames, outer first. */
export function aiCapabilityFrameStyle(capabilities: readonly AiCapability[]): Record<string, string> {
  return Object.fromEntries(
    capabilities.slice(0, 3).map((capability, index) => [`--frame-${index + 1}`, AI_CAPABILITY_COLOR_TOKEN[capability]]),
  );
}

/** Engines the deployment runs itself; they need no key and only report whether they answer. */
export type AiBuiltInEngineId = 'gpu' | 'voice-clone' | 'free-search';

export const AI_BUILT_IN_ENGINES: readonly { id: AiBuiltInEngineId; capabilities: AiCapability[] }[] = [
  { id: 'gpu', capabilities: ['image', 'video'] },
  { id: 'voice-clone', capabilities: ['audio'] },
  { id: 'free-search', capabilities: ['search'] },
];
