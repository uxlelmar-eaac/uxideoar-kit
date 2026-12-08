import { describe, expect, it } from 'vitest';
import { aiCapabilitiesOf, aiCapabilityFrameStyle, aiCapabilityGroupOf } from './aiCapabilities';

describe('aiCapabilitiesOf', () => {
  it('lists every use of a key that writes, paints and films', () => {
    expect(aiCapabilitiesOf({ id: 'grok' })).toEqual(['text', 'image', 'video']);
    expect(aiCapabilityGroupOf({ id: 'grok' })).toBe('visual');
  });

  it('keeps text-only, voice and search keys in their own sections', () => {
    expect(aiCapabilitiesOf({ id: 'anthropic' })).toEqual(['text']);
    expect(aiCapabilityGroupOf({ id: 'claude-subscription' })).toBe('text');
    expect(aiCapabilityGroupOf({ id: 'elevenlabs', capability: 'audio' })).toBe('audio');
    expect(aiCapabilitiesOf({ id: 'tavily', capability: 'search' })).toEqual(['search']);
  });

  it('treats ChatGPT, SuperGrok and Antigravity plans as image-capable', () => {
    expect(aiCapabilitiesOf({ id: 'chatgpt-subscription' })).toEqual(['text', 'image']);
    expect(aiCapabilitiesOf({ id: 'grok-subscription' })).toEqual(['text', 'image']);
    expect(aiCapabilitiesOf({ id: 'antigravity-subscription' })).toEqual(['text', 'image']);
    expect(aiCapabilityGroupOf({ id: 'chatgpt-subscription' })).toBe('visual');
    expect(aiCapabilitiesOf({ id: 'openai' })).toEqual(['text', 'image']);
  });

  it('colors one frame per capability, outer first', () => {
    expect(aiCapabilityFrameStyle(['text', 'image'])).toEqual({
      '--frame-1': 'var(--capability-text)',
      '--frame-2': 'var(--capability-image)',
    });
  });
});
