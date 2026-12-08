import type { ReactNode } from 'react';
import {
  HiOutlineChatBubbleBottomCenterText,
  HiOutlineCube,
  HiOutlineFaceSmile,
  HiOutlineFilm,
  HiOutlineNewspaper,
  HiOutlinePlus,
  HiOutlinePresentationChartLine,
  HiOutlineSparkles,
} from 'react-icons/hi2';

/** The API sends icon keys (`noticiero`, `pizarra`…), not glyphs: map them to real icons. */
const STYLE_ICON_BY_KEY: Record<string, ReactNode> = {
  noticiero: <HiOutlineNewspaper />,
  pizarra: <HiOutlinePresentationChartLine />,
  risa: <HiOutlineFaceSmile />,
  claqueta: <HiOutlineFilm />,
  foco: <HiOutlineChatBubbleBottomCenterText />,
  mas: <HiOutlinePlus />,
  animacion: <HiOutlineCube />,
};

const MAX_GLYPH_LENGTH = 2;

export function renderStyleIcon(iconKey: string): ReactNode {
  const mappedIcon = STYLE_ICON_BY_KEY[iconKey];
  if (mappedIcon) return mappedIcon;
  // Offline fallback cards already carry a single glyph (▣, ❝…).
  return [...iconKey].length <= MAX_GLYPH_LENGTH ? iconKey : <HiOutlineSparkles />;
}
