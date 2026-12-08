/** A storyboard use of a library still, as `/assets` reports it. */
export interface StillBoardUse {
  kind: string;
  id: string;
  title: string;
  detail: string;
  variant?: boolean;
  /** 1-based; older servers only say it in `detail` («Escena 3»). */
  sceneNumber?: number;
}

export interface GroupableStill {
  id: number;
  name: string;
  title?: string;
  url: string;
  createdAt: string;
  usage?: readonly StillBoardUse[];
}

export interface StillInScene<T extends GroupableStill> {
  still: T;
  /** What to show under the image: «Escena 03» or «Escena 03 · Variante». */
  label: string;
  isVariant: boolean;
}

export interface SceneStills<T extends GroupableStill> {
  sceneNumber: number;
  stills: StillInScene<T>[];
}

export interface StoryboardStills<T extends GroupableStill> {
  storyboardId: string;
  storyboardTitle: string;
  scenes: SceneStills<T>[];
  stillCount: number;
}

export interface GroupedStills<T extends GroupableStill> {
  storyboards: StoryboardStills<T>[];
  /** Images no storyboard uses yet: uploads, discarded generations… */
  loose: T[];
}

const SCENE_NUMBER_DIGITS = 2;

export const sceneLabel = (sceneNumber: number, isVariant = false): string =>
  `Escena ${String(sceneNumber).padStart(SCENE_NUMBER_DIGITS, '0')}${isVariant ? ' · Variante' : ''}`;

const sceneNumberOf = (use: StillBoardUse): number | null =>
  use.sceneNumber ?? (Number(/(\d+)$/.exec(use.detail)?.[1]) || null);

/** The name a still goes by: the server's title (storyboard · scene), else its file name. */
export const stillDisplayName = (still: GroupableStill): string => still.title?.trim() || still.name;

/**
 * Groups library stills by storyboard, then by scene in order; the image on
 * screen comes before kept variants. A still used in two places shows in both.
 * Storyboards follow `storyboardOrder` (the list's order); unknown ones go last.
 */
export function groupStillsByStoryboard<T extends GroupableStill>(
  stills: readonly T[],
  storyboardOrder: readonly string[] = [],
): GroupedStills<T> {
  const boards = new Map<string, StoryboardStills<T>>();
  const loose: T[] = [];
  for (const still of stills) {
    const uses = (still.usage ?? []).filter((use) => use.kind === 'storyboard');
    let placed = false;
    for (const use of uses) {
      const sceneNumber = sceneNumberOf(use);
      if (sceneNumber === null) continue;
      const board = boards.get(use.id) ?? { storyboardId: use.id, storyboardTitle: use.title, scenes: [], stillCount: 0 };
      boards.set(use.id, board);
      let scene = board.scenes.find((known) => known.sceneNumber === sceneNumber);
      if (!scene) {
        scene = { sceneNumber, stills: [] };
        board.scenes.push(scene);
      }
      if (scene.stills.some((known) => known.still.id === still.id)) continue;
      const isVariant = use.variant === true;
      scene.stills.push({ still, label: sceneLabel(sceneNumber, isVariant), isVariant });
      board.stillCount += 1;
      placed = true;
    }
    if (!placed) loose.push(still);
  }
  const rank = (id: string) => {
    const position = storyboardOrder.indexOf(id);
    return position === -1 ? Number.MAX_SAFE_INTEGER : position;
  };
  const storyboards = [...boards.values()].sort((left, right) => rank(left.storyboardId) - rank(right.storyboardId));
  for (const board of storyboards) {
    board.scenes.sort((left, right) => left.sceneNumber - right.sceneNumber);
    for (const scene of board.scenes) scene.stills.sort((left, right) => Number(left.isVariant) - Number(right.isVariant));
  }
  return { storyboards, loose };
}
