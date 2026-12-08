'use client';

import { useCallback, useState } from 'react';
import { buildSceneChatReference } from '../lib/buildSceneChatReference';
import { sceneSecondsFor, sceneSpanSeconds } from '../lib/sceneTiming';
import { filledScenes, type StudioScene } from '../lib/studioScene';
import type { ChatSceneReference } from '../components/StudioChat';

/**
 * Holds the Sloth-style scene reference attached to the next agent message.
 * `index` counts scenes with text, as the timeline and the render do.
 */
export function useStudioSceneChatReference(scenes: readonly StudioScene[] | null) {
  const [chatReference, setChatReference] = useState<ChatSceneReference | null>(null);

  const referScene = useCallback(
    (index: number) => {
      const filled = filledScenes(scenes);
      const scene = filled[index];
      if (!scene) return;
      const span = sceneSpanSeconds(sceneSecondsFor(filled), index);
      setChatReference(
        buildSceneChatReference({
          index,
          text: scene.text,
          startSeconds: span.startSeconds,
          endSeconds: span.endSeconds,
        }),
      );
    },
    [scenes],
  );

  const clearChatReference = useCallback(() => setChatReference(null), []);

  return { chatReference, referScene, clearChatReference };
}
