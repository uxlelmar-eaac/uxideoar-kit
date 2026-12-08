import { joinSceneVideo } from './ffmpeg-scene-filters';
import { cameraMotion } from './ffmpeg-scene-motion';
import { buildSubtitleFile } from './ffmpeg-timing';

describe('cameraMotion', () => {
  it('follows the look when the scene says auto', () => {
    expect(cameraMotion('auto', 'plano', 1280, 720, 5)).toContain("z='min(1+0.0008*on");
    expect(cameraMotion(undefined, 'fijo', 1280, 720, 5)).toBe('scale=1280:720,setsar=1');
  });

  it('zooms out and pans across the scene frames', () => {
    expect(cameraMotion('zoomOut', 'plano', 1280, 720, 5)).toContain("z='max(1.06-0.0008*on");
    expect(cameraMotion('panLeft', 'plano', 1280, 720, 5)).toContain('1-on/150');
    expect(cameraMotion('panRight', 'plano', 1280, 720, 2)).toContain('on/60');
  });

  it('keeps a scene still when asked, whatever the look', () => {
    expect(cameraMotion('fijo', 'plano', 720, 1280, 5)).toBe('scale=720:1280,setsar=1');
  });
});

describe('joinSceneVideo transitions', () => {
  it('fades by default', () => {
    expect(joinSceneVideo([3, 3])).toEqual([
      '[v0][v1]xfade=transition=fade:duration=0.4:offset=2.600[vcat]',
    ]);
  });

  it('uses the transition of the scene that enters', () => {
    const chain = joinSceneVideo([3, 3, 3, 3], [undefined, 'slide', 'cut', 'wipe']);
    expect(chain[0]).toContain('transition=slideleft:duration=0.4');
    expect(chain[1]).toContain('transition=fade:duration=0.033');
    expect(chain[2]).toContain('transition=wipeleft:duration=0.4');
  });

  it('steers slides and push-ins with the camera of an animated render', () => {
    const chain = joinSceneVideo(
      [3, 3, 3, 3],
      [undefined, 'slide', 'slide', undefined],
      ['zoomIn', 'panRight', 'panLeft', 'zoomIn'],
      0.7,
    );
    expect(chain[0]).toContain('transition=smoothleft:duration=0.7');
    expect(chain[1]).toContain('transition=smoothright:duration=0.7');
    expect(chain[2]).toContain('transition=zoomin:duration=0.7');
  });

  it('shortens the crossfade so a short scene outlasts both of its fades', () => {
    expect(joinSceneVideo([3, 1, 3], [], [], 0.7)[0]).toContain('duration=0.5');
  });
});

describe('buildSubtitleFile text position', () => {
  it('tags cues with their alignment and drops hidden ones', () => {
    const srt = buildSubtitleFile(
      [
        { index: 0, text: 'Arriba', backgroundId: null, textPosition: 'top' },
        { index: 1, text: 'Oculta', backgroundId: null, textPosition: 'hidden' },
        { index: 2, text: 'Abajo', backgroundId: null, textPosition: 'bottom' },
        { index: 3, text: 'Normal', backgroundId: null },
      ],
      [2, 2, 2, 2],
    );
    expect(srt).toContain('{\\an8}Arriba');
    expect(srt).not.toContain('Oculta');
    expect(srt).toContain('2\n00:00:04,000 --> 00:00:06,000\n{\\an2}Abajo');
    expect(srt).toContain('3\n00:00:06,000 --> 00:00:08,000\nNormal');
  });

  it('stays a valid file when every cue is hidden', () => {
    const srt = buildSubtitleFile(
      [{ index: 0, text: 'x', backgroundId: null, textPosition: 'hidden' }],
      [3],
    );
    expect(srt.startsWith('1\n00:00:00,000 --> 00:00:00,001')).toBe(true);
  });
});
