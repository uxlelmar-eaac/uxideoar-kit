import type { Avatar } from '../api/avatars.api';

export interface CostLine {
  route: string;
  images: number;
  usd: number;
}

/** Real spend of an avatar by route, from the cost each shot recorded (AV-5.1). */
export const costByRoute = (avatar: Pick<Avatar, 'shots'>): CostLine[] => {
  const lines = new Map<string, CostLine>();
  for (const shot of avatar.shots) {
    if (!shot.provider || shot.costUsd === null) continue;
    const route = shot.provider.split(':')[0];
    const line = lines.get(route) ?? { route, images: 0, usd: 0 };
    lines.set(route, {
      route,
      images: line.images + Math.max(1, shot.attempts),
      usd: line.usd + shot.costUsd,
    });
  }
  return [...lines.values()].sort((a, b) => b.usd - a.usd);
};
