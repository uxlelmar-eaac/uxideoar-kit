import {
  VISUAL_STYLE_IDS,
  visualStyleOrNull,
  type VisualStyleId,
} from '../domain/visual-style';
import {
  ffmpegColour,
  glowFilter,
  visualStyleFilter,
} from './ffmpeg-visual-style-filters';

const scene = { sceneIndex: 3, width: 1080, height: 1920, seconds: 4 };
const filterFor = (id: VisualStyleId): string =>
  visualStyleFilter(visualStyleOrNull(id)!, scene);

describe('visualStyleFilter', () => {
  it.each(VISUAL_STYLE_IDS)(
    '%s closes on the shared format so xfade can join scenes',
    id => {
      expect(filterFor(id).endsWith(',fps=30,format=yuv420p,setsar=1')).toBe(
        true,
      );
    },
  );

  it.each(VISUAL_STYLE_IDS)(
    '%s keeps branch labels unique to the scene',
    id => {
      const labels = filterFor(id).match(/\[[^\]]+\]/g) ?? [];
      for (const label of labels) {
        expect(label.startsWith('[vs3')).toBe(true);
      }
    },
  );

  it.each(VISUAL_STYLE_IDS)(
    '%s escapes every comma inside quoted expressions',
    id => {
      const quoted = filterFor(id).match(/'[^']*'/g) ?? [];
      for (const expression of quoted) {
        expect(expression.replace(/\\,/g, '')).not.toContain(',');
      }
    },
  );

  it.each<[VisualStyleId, string]>([
    ['neon-hologram', 'drawgrid=w=iw:h=4'],
    ['neon-hologram', 'chromashift=cbh=-4:crh=4'],
    ['neon-cyberpunk', 'gblur=sigma=7'],
    ['paper-cutout', 'noise=alls=6:allf=0'],
    ['paper-isometric', 'vignette='],
    ['blueprint', 'edgedetect='],
    ['blueprint', 'drawgrid=w=200:h=200'],
    ['thermal', 'lutrgb=r='],
    ['anime', 'bilateral='],
    ['digital-rain', 'nullsrc=s=99x175:r=30:d=4'],
    ['digital-rain', 'flags=neighbor'],
    ['watercolor', 'blend=c0_mode=multiply'],
    ['claymation', 'fps=12'],
    ['animated-3d', 'colorbalance=rs=0.04'],
    ['animated-3d', 'vignette=PI/6'],
  ])('%s uses %s', (id, fragment) => {
    expect(filterFor(id)).toContain(fragment);
  });

  it('brings claymation back to 30 fps after the stop-motion cadence', () => {
    const chain = filterFor('claymation');
    expect(chain.indexOf('fps=12')).toBeLessThan(chain.lastIndexOf('fps=30'));
  });
});

describe('visual style helpers', () => {
  it('screens a blurred copy for the glow', () => {
    expect(glowFilter(scene, 10)).toBe(
      'format=yuv420p,split[vs3gs][vs3gb];' +
        '[vs3gb]scale=iw/2:ih/2,gblur=sigma=5,scale=1080:1920,format=yuv420p[vs3gc];' +
        '[vs3gs][vs3gc]blend=c0_mode=screen:c0_opacity=0.6:c1_mode=normal:c1_opacity=1:c2_mode=normal:c2_opacity=1',
    );
  });

  it('converts css hex to the ffmpeg colour form', () => {
    expect(ffmpegColour('#0b3d91')).toBe('0x0b3d91');
  });
});
