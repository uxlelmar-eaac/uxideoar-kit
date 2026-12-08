import {
  captionTracksOf,
  captionXmlToText,
  pickCaptionTrack,
} from './youtube-transcript.client';

describe('youtube transcript', () => {
  const tracks = [
    { baseUrl: 'u1', languageCode: 'fr' },
    { baseUrl: 'u2', languageCode: 'es', kind: 'asr' },
    { baseUrl: 'u3', languageCode: 'en-US' },
  ];

  it('prefers human captions in a preferred language over automatic ones', () => {
    expect(pickCaptionTrack(tracks)?.baseUrl).toBe('u3');
    expect(pickCaptionTrack(tracks.slice(0, 2))?.baseUrl).toBe('u2');
    expect(pickCaptionTrack(tracks.slice(0, 1))?.baseUrl).toBe('u1');
    expect(pickCaptionTrack([])).toBeNull();
  });

  it('reads tracks from a player response', () => {
    expect(
      captionTracksOf({
        captions: {
          playerCaptionsTracklistRenderer: {
            captionTracks: [...tracks, { baseUrl: '', languageCode: 'x' }],
          },
        },
      }),
    ).toHaveLength(3);
    expect(captionTracksOf(null)).toEqual([]);
  });

  it('turns classic and srv3 caption XML into text', () => {
    expect(
      captionXmlToText(
        '<transcript><text start="0">Hola &amp;amp; adiós</text><text>dos</text></transcript>',
      ),
    ).toBe('Hola &amp; adiós dos');
    expect(
      captionXmlToText(
        '<timedtext><body><p t="0"><s>uno</s><s> tres</s></p></body></timedtext>',
      ),
    ).toBe('uno tres');
  });
});
