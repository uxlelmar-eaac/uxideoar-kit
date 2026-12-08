import type { VisualStyle, VisualStyleId } from '../domain/visual-style';

/**
 * ffmpeg treatment of each visual style. Every fragment is appended to a
 * scene chain after scale and motion, may branch with labels unique to the
 * scene, and ends in the same format and frame rate so `xfade` can join
 * scenes. Commas inside expressions are escaped for filter_complex.
 */

const OUTPUT_FRAMES_PER_SECOND = 30;

export interface VisualStyleScene {
  readonly sceneIndex: number;
  readonly width: number;
  readonly height: number;
  readonly seconds: number;
}

type StyleTreatment = (scene: VisualStyleScene, style: VisualStyle) => string;

/** Prefix for the labels of one scene so branches never collide across scenes. */
const labelFor = (scene: VisualStyleScene, name: string): string =>
  `[vs${scene.sceneIndex}${name}]`;

/**
 * Blends only the luma plane; chroma stays the frame's own (`normal` at full
 * opacity is the top input). Screening chroma shifts hues, and staying in YUV
 * avoids an RGB round trip that took 7x longer.
 */
const lumaBlend = (mode: 'screen' | 'multiply', opacity: number): string =>
  `blend=c0_mode=${mode}:c0_opacity=${opacity}:c1_mode=normal:c1_opacity=1:c2_mode=normal:c2_opacity=1`;

/** Runs a costly branch at half size and scales it back; soft detail looks the same. */
const atHalfSize = (scene: VisualStyleScene, filters: string): string =>
  `scale=iw/2:ih/2,${filters},scale=${scene.width}:${scene.height},format=yuv420p`;

/** Bright areas bleed light: a blurred copy screened over the frame. */
export const glowFilter = (
  scene: VisualStyleScene,
  sigma: number,
  opacity = 0.6,
): string => {
  const sharp = labelFor(scene, 'gs');
  const soft = labelFor(scene, 'gb');
  const blurred = labelFor(scene, 'gc');
  return (
    `format=yuv420p,split${sharp}${soft};` +
    `${soft}${atHalfSize(scene, `gblur=sigma=${sigma / 2}`)}${blurred};` +
    `${sharp}${blurred}${lumaBlend('screen', opacity)}`
  );
};

/** Short, rare colour tear: on for 80 ms every few seconds. Expects YUV. */
const glitchBurst = (periodSeconds: number): string =>
  `chromashift=cbh=-14:crh=14:enable='lt(mod(t\\,${periodSeconds})\\,0.08)'`;

const PAPER_GRAIN = 'noise=alls=6:allf=0';

/**
 * Falling code columns drawn on a coarse grid and scaled up without
 * smoothing, so each cell reads as a glyph. Generated in the graph: no
 * overlay file to build, license or ship per template size.
 */
const digitalRainSource = (scene: VisualStyleScene): string => {
  const cellPx = Math.max(8, Math.round(scene.width / 100));
  const columns = Math.ceil(scene.width / cellPx);
  const rows = Math.ceil(scene.height / cellPx);
  const distanceFromHead = 'mod(T*(6+mod(X*7\\,11))+mod(X*53\\,97)\\,H+24)-Y';
  const brightness =
    `if(between(${distanceFromHead}\\,0\\,16)\\,` +
    `(255-(${distanceFromHead})*15)*gt(random(0)\\,0.25)\\,0)`;
  return (
    `nullsrc=s=${columns}x${rows}:r=${OUTPUT_FRAMES_PER_SECOND}:d=${scene.seconds},format=gray,` +
    `geq=lum='${brightness}',scale=${scene.width}:${scene.height}:flags=neighbor`
  );
};

/** Grey 0..255 to a heat palette: deep blue, purple, red, orange, pale yellow. */
const HEAT_PALETTE =
  "lutrgb=r='clip(20+val*2.2\\,0\\,255)'" +
  ":g='clip((val-110)*1.8\\,0\\,255)'" +
  ":b='clip(170-abs(val-60)*2\\,0\\,255)+clip((val-220)*4\\,0\\,160)'";

/** Edge lines (white) on black to blueprint: black becomes #0b3d91, white stays white. */
const BLUEPRINT_PALETTE =
  "lutrgb=r='11+val*244/255':g='61+val*194/255':b='145+val*110/255'";

const TREATMENTS: Record<VisualStyleId, StyleTreatment> = {
  'neon-hologram': scene =>
    [
      'eq=contrast=1.2:saturation=1.5',
      // Push chroma towards blue and violet; a LUT on U/V, no RGB conversion.
      "lutyuv=u='val+12':v='val+4'",
      glowFilter(scene, 10),
      'chromashift=cbh=-4:crh=4',
      'drawgrid=w=iw:h=4:t=1:color=black@0.35',
      "eq=brightness='0.03*sin(2*PI*t*7)':eval=frame",
      glitchBurst(3.1),
    ].join(','),
  'neon-cyberpunk': scene =>
    [
      'curves=preset=increase_contrast',
      'eq=saturation=1.6',
      glowFilter(scene, 14),
      'vignette=PI/4',
    ].join(','),
  'paper-cutout': () =>
    [
      "lutrgb=r='floor(val/16)*16+8':g='floor(val/16)*16+8':b='floor(val/16)*16+8'",
      PAPER_GRAIN,
      'eq=saturation=0.9',
    ].join(','),
  'paper-isometric': () =>
    [PAPER_GRAIN, 'eq=saturation=0.95', 'vignette=PI/7'].join(','),
  blueprint: () =>
    [
      'edgedetect=low=0.08:high=0.2',
      'format=rgb24',
      BLUEPRINT_PALETTE,
      'drawgrid=w=40:h=40:t=1:color=white@0.12',
      'drawgrid=w=200:h=200:t=2:color=white@0.22',
    ].join(','),
  thermal: () =>
    [
      'format=gray',
      'format=rgb24',
      HEAT_PALETTE,
      'gblur=sigma=1.2',
      'noise=alls=7:allf=t',
    ].join(','),
  anime: () =>
    [
      'bilateral=sigmaS=8:sigmaR=0.1',
      'unsharp=5:5:0.8',
      'eq=saturation=1.15',
    ].join(','),
  'digital-rain': scene => {
    const base = labelFor(scene, 'rb');
    const rain = labelFor(scene, 'rr');
    return (
      `format=gray,curves=all='0/0 0.5/0.3 1/1'${base};` +
      `${digitalRainSource(scene)}${rain};` +
      `${base}${rain}blend=all_mode=screen,format=rgb24,` +
      'colorchannelmixer=rr=0.15:rg=0:rb=0:gr=0:gg=1:gb=0:br=0:bg=0:bb=0.25,format=yuv420p,' +
      glitchBurst(4.3)
    );
  },
  watercolor: scene => {
    const wash = labelFor(scene, 'wa');
    const source = labelFor(scene, 'wb');
    const pigment = labelFor(scene, 'wc');
    return (
      `bilateral=sigmaS=10:sigmaR=0.25,format=yuv420p,split${wash}${source};` +
      `${source}${atHalfSize(scene, 'edgedetect=low=0.05:high=0.15,negate')}${pigment};` +
      `${wash}${pigment}${lumaBlend('multiply', 0.25)},` +
      `${PAPER_GRAIN},eq=saturation=0.85:brightness=0.04`
    );
  },
  claymation: (scene, style) =>
    [
      'colorbalance=rs=0.05:bs=-0.03',
      `fps=${style.framesPerSecond ?? OUTPUT_FRAMES_PER_SECOND}`,
      // A real set shakes a pixel or two between shots.
      "crop=w=iw-4:h=ih-4:x='2+2*(random(1)-0.5)':y='2+2*(random(2)-0.5)'",
      `scale=${scene.width}:${scene.height}`,
    ].join(','),
  // Warm, saturated light with a soft bloom, like a lit 3D render.
  'animated-3d': scene =>
    [
      'colorbalance=rs=0.04:gs=0.01:bs=-0.04',
      'eq=saturation=1.15:contrast=1.04:brightness=0.02',
      glowFilter(scene, 8),
      'vignette=PI/6',
    ].join(','),
};

/** The style's treatment for one scene, closed on the shared output format. */
export const visualStyleFilter = (
  style: VisualStyle,
  scene: VisualStyleScene,
): string =>
  `${TREATMENTS[style.id](scene, style)},fps=${OUTPUT_FRAMES_PER_SECOND},format=yuv420p,setsar=1`;

/** `#rrggbb` to the `0xRRGGBB` form ffmpeg colour options take. */
export const ffmpegColour = (hex: string): string =>
  `0x${hex.replace('#', '')}`;
