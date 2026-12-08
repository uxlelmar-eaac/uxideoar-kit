'use client';

import { useQuery } from '@tanstack/react-query';
import { listStyleCards, type StyleCard } from '../api/styles.api';
import {
  DEFAULT_STYLE_ID,
  VIDEO_STYLES,
  type VideoStyle,
  type VideoStyleId,
} from '../lib/videoStyles';

/** Maps API StyleCard → legacy VideoStyle shape used by StudioPage. */
export const styleCardToVideoStyle = (card: StyleCard): VideoStyle => ({
  id: card.id as VideoStyleId,
  name: card.title,
  description: card.description,
  icon: card.icon,
  preferredFormatId: card.defaults.preferredFormatId as VideoStyle['preferredFormatId'],
  defaultTone: card.defaults.defaultTone,
  defaultLookId: card.defaults.defaultLookId,
  voiceRecommended: card.defaults.voiceRecommended,
});

const FALLBACK_CARDS: StyleCard[] = [
  ...VIDEO_STYLES.map((style) => ({
    id: style.id,
    title: style.name,
    description: style.description,
    skill: style.id,
    icon: style.icon,
    defaults: {
      preferredFormatId: style.preferredFormatId,
      defaultTone: style.defaultTone,
      defaultLookId: style.defaultLookId,
      voiceRecommended: style.voiceRecommended,
      ...(style.defaultVisualStyleId ? { defaultVisualStyleId: style.defaultVisualStyleId } : {}),
    },
    scriptSystemExtra: '',
    stages:
      style.id === 'cita'
        ? [
            { name: 'Text', readyKey: 'script.md', phase: 'script' as const },
            { name: 'Video', readyKey: 'out/final.mp4', phase: 'video' as const },
          ]
        : style.id === 'reel' || style.id === 'animado-3d'
          ? [
              { name: 'Brief', readyKey: 'brief.md', phase: 'idea' as const },
              { name: 'Script', readyKey: 'script.md', phase: 'script' as const },
              {
                name: 'Voice',
                readyKey: 'narration.wav',
                phase: 'sound' as const,
              },
              {
                name: 'Scenes',
                readyKey: 'scenes.json',
                phase: 'video' as const,
              },
              {
                name: 'Video',
                readyKey: 'out/final.mp4',
                phase: 'video' as const,
              },
            ]
          : [
              {
                name: 'Research',
                readyKey: 'research.md',
                phase: 'idea' as const,
              },
              { name: 'Script', readyKey: 'script.md', phase: 'script' as const },
              {
                name: 'Voice',
                readyKey: 'narration.wav',
                phase: 'sound' as const,
              },
              {
                name: 'Scenes',
                readyKey: 'scenes.json',
                phase: 'video' as const,
              },
              {
                name: 'Video',
                readyKey: 'out/final.mp4',
                phase: 'video' as const,
              },
            ],
  })),
  {
    id: 'nuevo-estilo',
    title: 'Nuevo estilo',
    description:
      'Cuéntale el video que quieres hacer y arma tu propio estilo con su card.',
    skill: 'crear-estilo',
    icon: 'mas',
    defaults: {
      preferredFormatId: 'youtube',
      defaultTone: 'didactico',
      defaultLookId: 'plano',
      voiceRecommended: true,
    },
    scriptSystemExtra: '',
  },
];

export function useStyleCards() {
  return useQuery({
    queryKey: ['styles', 'cards'],
    queryFn: listStyleCards,
    staleTime: 60_000,
    placeholderData: FALLBACK_CARDS,
  });
}

export { DEFAULT_STYLE_ID, FALLBACK_CARDS };
