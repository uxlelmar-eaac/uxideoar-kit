import {
  assertRecordingBytes,
  assertRecordingSeconds,
  recordingAssetName,
  sniffRecording,
  VoiceRecordingRuleError,
} from './voice-recording';

const withHead = (head: number[] | string, size = 32): Buffer => {
  const start =
    typeof head === 'string' ? Buffer.from(head, 'latin1') : Buffer.from(head);
  return Buffer.concat([start, Buffer.alloc(Math.max(0, size - start.length))]);
};

describe('voice recording rules', () => {
  it('recognizes what each browser records', () => {
    expect(sniffRecording(withHead([0x1a, 0x45, 0xdf, 0xa3]))).toBe('webm'); // Chrome, Edge
    expect(sniffRecording(withHead('OggS'))).toBe('ogg'); // Firefox
    expect(sniffRecording(withHead('\u0000\u0000\u0000\u001cftypM4A '))).toBe(
      'mp4',
    ); // Safari
    expect(sniffRecording(withHead('RIFF\u0000\u0000\u0000\u0000WAVE'))).toBe(
      'wav',
    );
    expect(sniffRecording(withHead('ID3'))).toBe('mp3');
    expect(sniffRecording(withHead('<html>'))).toBeNull();
  });

  it('refuses empty, oversized and unknown bytes with Spanish messages', () => {
    expect(() => assertRecordingBytes(Buffer.alloc(0))).toThrow('vacía');
    expect(() => assertRecordingBytes({})).toThrow(VoiceRecordingRuleError);
    expect(() =>
      assertRecordingBytes(withHead('OggS', 7 * 1024 * 1024)),
    ).toThrow('6 MB');
    expect(() => assertRecordingBytes(withHead('%PDF-1.7'))).toThrow('formato');
    expect(assertRecordingBytes(withHead('OggS')).container).toBe('ogg');
  });

  it('asks for 4 to 30 seconds', () => {
    expect(() => assertRecordingSeconds(2.4)).toThrow('2.4 s');
    expect(() => assertRecordingSeconds(Number.NaN)).toThrow('al menos 4 s');
    expect(() => assertRecordingSeconds(31)).toThrow('máximo es 30 s');
    expect(() => assertRecordingSeconds(12)).not.toThrow();
  });

  it('names the library audio by date', () => {
    expect(recordingAssetName(new Date(2026, 10, 19, 14, 5, 9))).toBe(
      'grabacion-de-voz-2026-11-19-140509.mp3',
    );
  });
});
