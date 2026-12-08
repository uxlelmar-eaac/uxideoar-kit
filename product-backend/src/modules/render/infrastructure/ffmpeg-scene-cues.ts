/** Library clips (MP4/WebM) play as moving backgrounds instead of a still. */
export const isClipPath = (path: string): boolean =>
  /\.(mp4|webm|mov)$/i.test(path);
