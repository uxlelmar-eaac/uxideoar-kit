/**
 * Visual styles: the aesthetic of a video, orthogonal to the style card
 * (genre) and the look (camera and framing). A style decides how scene
 * images are drawn and how the frame is treated (subtitles have their own
 * styles, PLAN-SUBTITULOS). The ffmpeg
 * treatment lives in infrastructure; this catalog only holds what the domain
 * and the image prompt need.
 */

export const VISUAL_STYLE_IDS = [
  'neon-hologram',
  'neon-cyberpunk',
  'paper-cutout',
  'paper-isometric',
  'blueprint',
  'thermal',
  'anime',
  'digital-rain',
  'watercolor',
  'claymation',
  'animated-3d',
] as const;

export type VisualStyleId = (typeof VISUAL_STYLE_IDS)[number];

/** Clip styles the AI video engines accept (`scene-kind.ts` AI_VIDEO_STYLES). */
type AiVideoStyleId =
  | 'cinematic'
  | 'anime'
  | '3d'
  | 'clay'
  | 'cartoon'
  | 'watercolor'
  | 'realistic';

export interface VisualStyle {
  readonly id: VisualStyleId;
  /** Appended to every scene image prompt; replaces the generic cinematic line. */
  readonly imagePromptStyle: string;
  /** `#rrggbb` behind scenes without an image and behind the cover. */
  readonly fallbackBackground: string;
  /** The look depends on generated images; without a provider only colour and type remain. */
  readonly requiresImages: boolean;
  /** Stop-motion cadence. Absent keeps the render frame rate. */
  readonly framesPerSecond?: number;
  /** How AI clips of this style move; appended to every animation prompt. */
  readonly clipMotionStyle?: string;
  /** Clip style asked of the AI video engines when the scene keeps the default one. */
  readonly aiVideoStyle?: AiVideoStyleId;
}

/** Image APIs cap prompts at 1000 characters; the style block must leave room for the scene. */
export const MAX_VISUAL_STYLE_PROMPT_CHARACTERS = 220;

const CATALOG: Record<VisualStyleId, VisualStyle> = {
  'neon-hologram': {
    id: 'neon-hologram',
    imagePromptStyle:
      'Futuristic holographic projection, glowing translucent neon light in cyan, magenta and violet, dark background, digital glitch accents, cyberpunk technology aesthetic.',
    fallbackBackground: '#05010f',
    requiresImages: false,
  },
  'neon-cyberpunk': {
    id: 'neon-cyberpunk',
    imagePromptStyle:
      'Night futuristic city, vibrant neon signs in blue, pink and purple, wet reflective streets, dark moody atmosphere with luminous accents, cyberpunk.',
    fallbackBackground: '#0a0618',
    requiresImages: false,
  },
  'paper-cutout': {
    id: 'paper-cutout',
    imagePromptStyle:
      'Handmade paper cutout collage, flat layered colored paper shapes with visible cut edges and soft drop shadows, paper texture, craft 2D style.',
    fallbackBackground: '#efe6d2',
    requiresImages: true,
  },
  'paper-isometric': {
    id: 'paper-isometric',
    imagePromptStyle:
      'Isometric 3D diorama made of layered paper, 3/4 isometric view without perspective, miniature model, soft shadows, clean pastel colors.',
    fallbackBackground: '#e8eef5',
    requiresImages: true,
  },
  blueprint: {
    id: 'blueprint',
    imagePromptStyle:
      'Technical architectural blueprint drawing, thin white and light-blue lines on classic blueprint blue background, engineering schematic, measurement marks.',
    fallbackBackground: '#0b3d91',
    requiresImages: false,
  },
  thermal: {
    id: 'thermal',
    imagePromptStyle:
      'Thermal infrared camera footage, heat map colors, hot areas in red, orange and yellow, cold areas in deep blue and purple, surveillance look.',
    fallbackBackground: '#14002e',
    requiresImages: false,
  },
  anime: {
    id: 'anime',
    imagePromptStyle:
      'Japanese anime style illustration, clean line art, flat cel-shaded colors, expressive characters, characteristic anime shading, vibrant sky.',
    fallbackBackground: '#fdf6e3',
    requiresImages: true,
  },
  'digital-rain': {
    id: 'digital-rain',
    imagePromptStyle:
      'Green monochrome digital world, cascading green code characters, dark background, digital glitch, simulated reality aesthetic.',
    fallbackBackground: '#000000',
    requiresImages: false,
  },
  watercolor: {
    id: 'watercolor',
    imagePromptStyle:
      'Watercolor painting, soft brush strokes, colors bleeding and blending into each other, wet paper texture, artistic organic look, white paper showing through.',
    fallbackBackground: '#faf7f0',
    requiresImages: true,
  },
  claymation: {
    id: 'claymation',
    imagePromptStyle:
      'Stop-motion clay animation, handmade plasticine figures with visible fingerprints, rounded soft shapes, miniature set, warm studio lighting.',
    fallbackBackground: '#f2d7b6',
    requiresImages: true,
    framesPerSecond: 12,
  },
  // Family 3D feature film look, described without studio names: providers refuse them.
  'animated-3d': {
    id: 'animated-3d',
    imagePromptStyle:
      'Stylized 3D animated feature film look, appealing rounded characters with big expressive eyes, soft subsurface skin, warm cinematic lighting, shallow depth of field, vibrant warm palette.',
    fallbackBackground: '#fbe3c4',
    requiresImages: true,
    clipMotionStyle:
      'Animate like a 3D family feature film: appealing squash and stretch, expressive eyes and faces, gentle secondary motion. Characters react silently with mouths closed, no lip-sync.',
    aiVideoStyle: '3d',
  },
};

export const isVisualStyleId = (value: unknown): value is VisualStyleId =>
  typeof value === 'string' &&
  (VISUAL_STYLE_IDS as readonly string[]).includes(value);

/** Image APIs reject prompts longer than this. */
export const MAX_IMAGE_PROMPT_CHARACTERS = 1000;

/**
 * Ends a free prompt with the style block, trimming the prompt (never the
 * style) so a manually regenerated scene matches the rest of the video.
 */
export const withVisualStyle = (
  prompt: string,
  style: VisualStyle | null,
): string => {
  const trimmed = prompt.trim();
  if (style === null) return trimmed.slice(0, MAX_IMAGE_PROMPT_CHARACTERS);
  const room = MAX_IMAGE_PROMPT_CHARACTERS - style.imagePromptStyle.length - 1;
  return `${trimmed.slice(0, room)} ${style.imagePromptStyle}`;
};

/** Unknown or absent ids mean "no visual style": the render behaves as before. */
export const visualStyleOrNull = (
  requested: string | null | undefined,
): VisualStyle | null =>
  isVisualStyleId(requested) ? CATALOG[requested] : null;
