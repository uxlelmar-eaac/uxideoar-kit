import { BadRequestException, HttpException, HttpStatus } from '@nestjs/common';

export const DEFAULT_MAX_OPEN_JOBS_PER_USER = 3;
export const DEFAULT_MAX_VIDEO_SECONDS = 600;

/** Spanish narration speed of the default edge-tts voice, rounded down. */
const WORDS_PER_SECOND = 2.5;

/** `0` disables a limit; anything unreadable falls back to the default. */
const readLimit = (name: string, fallback: number): number => {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const value = Number(raw);
  return Number.isInteger(value) && value >= 0 ? value : fallback;
};

export const renderLimits = (): {
  maxOpenJobs: number;
  maxVideoSeconds: number;
} => ({
  maxOpenJobs: readLimit(
    'RENDER_MAX_OPEN_JOBS_PER_USER',
    DEFAULT_MAX_OPEN_JOBS_PER_USER,
  ),
  maxVideoSeconds: readLimit(
    'RENDER_MAX_VIDEO_SECONDS',
    DEFAULT_MAX_VIDEO_SECONDS,
  ),
});

/** Narration length predicted from the script, before any audio exists. */
export const estimateNarrationSeconds = (scriptText: string): number => {
  const words = scriptText.trim().split(/\s+/).filter(Boolean).length;
  return Math.ceil(words / WORDS_PER_SECOND);
};

/**
 * Messages are shown to the user as-is by the panel, hence Spanish.
 *
 * Refuses a render that would hog the shared machine: too many jobs already
 * waiting for the same person, or a script whose narration runs too long.
 */
export const assertWithinRenderQuota = (input: {
  openJobs: number;
  scriptText: string;
}): void => {
  const { maxOpenJobs, maxVideoSeconds } = renderLimits();
  if (maxOpenJobs > 0 && input.openJobs >= maxOpenJobs) {
    throw new HttpException(
      {
        code: 'RENDER_QUEUE_FULL',
        message: `Ya tienes ${input.openJobs} videos en proceso; espera a que termine uno (máximo ${maxOpenJobs} a la vez).`,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
  const seconds = estimateNarrationSeconds(input.scriptText);
  if (maxVideoSeconds > 0 && seconds > maxVideoSeconds) {
    throw new BadRequestException({
      code: 'RENDER_VIDEO_TOO_LONG',
      message: `El guion duraría unos ${seconds} s narrado y el máximo es ${maxVideoSeconds} s. Acórtalo o divídelo en dos videos.`,
    });
  }
};
