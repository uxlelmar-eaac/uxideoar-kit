import {
  assetObjectKey,
  assetRelativePath,
  avatarObjectKey,
  renderObjectKey,
} from './storage-keys';

describe('storage-keys', () => {
  it('normaliza claves de assets con y sin prefijo', () => {
    expect(assetObjectKey('12/a.png')).toBe('assets/12/a.png');
    expect(assetObjectKey('assets/12/a.png')).toBe('assets/12/a.png');
    expect(assetRelativePath('assets/12/a.png')).toBe('12/a.png');
    expect(assetRelativePath('12/a.png')).toBe('12/a.png');
  });

  it('arma claves de avatares y renders', () => {
    expect(avatarObjectKey('uuid', 'frontal.v1.png')).toBe(
      'avatars/uuid/frontal.v1.png',
    );
    expect(renderObjectKey('job-1', 'out/video.mp4')).toBe(
      'renders/job-1/out/video.mp4',
    );
  });
});
