/**
 * 2D presenter: a stylized character at a news desk speaks the scene with
 * lip sync, next to a screen that shows the scene still (or the headline
 * as a slide). It is the avatar kind's fallback when no GPU worker is up.
 */
import { CHARACTERS, drawCharacter } from '../draw/characters.ts';
import { drawBackdrop, drawCover, easeOutCubic, fitText, font, loadPicture, phase, roundRect } from '../draw/kit.ts';
import { mouthTrack } from '../lipsync.ts';
import { firstSentence, specChoice } from '../payload.ts';
import type { FrameContext, Template } from '../render.ts';
import { poseAt } from './cartoon.ts';

export const avatar2dTemplate: Template = async ({ payload, palette, frameCount }) => {
  const character = specChoice(payload.spec, 'character', CHARACTERS, 'robot');
  const image = await loadPicture(payload.image);
  const headline = firstSentence(payload.text, 80);
  const mouths = await mouthTrack(payload.audio?.data ?? null, payload.framesPerSecond, frameCount);
  const colour = palette.accent;

  return ({ ctx, width, height, t, frame, duration }: FrameContext) => {
    const unit = Math.min(width, height);
    const portrait = height > width;
    drawBackdrop(ctx, palette, width, height, t, duration);
    const margin = unit * 0.06;
    const screen = portrait
      ? { x: margin, y: margin, w: width - margin * 2, h: height * 0.42 }
      : { x: width * 0.42, y: margin * 1.5, w: width * 0.54, h: height * 0.62 };
    const reveal = easeOutCubic(phase(t, 0.1, 0.6));
    ctx.save();
    ctx.globalAlpha = reveal;
    roundRect(ctx, screen.x, screen.y, screen.w, screen.h, unit * 0.025);
    ctx.fillStyle = palette.backgroundAlt;
    ctx.fill();
    ctx.clip();
    if (image) {
      drawCover(ctx, image, screen.x, screen.y, screen.w, screen.h, 1.02 + 0.08 * (t / duration));
    } else {
      const slide = fitText(ctx, headline, { maxWidth: screen.w * 0.84, maxLines: 4, maxSize: unit * 0.07, minSize: unit * 0.035, weight: 800, family: palette.displayFont });
      ctx.font = font(800, slide.size, palette.displayFont);
      ctx.fillStyle = palette.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      slide.lines.forEach((line, row) =>
        ctx.fillText(line, screen.x + screen.w / 2, screen.y + screen.h / 2 + (row - (slide.lines.length - 1) / 2) * slide.lineHeight),
      );
    }
    ctx.restore();
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = unit * 0.006;
    ctx.globalAlpha = reveal;
    roundRect(ctx, screen.x, screen.y, screen.w, screen.h, unit * 0.025);
    ctx.stroke();
    ctx.globalAlpha = 1;

    const deskTop = portrait ? height * 0.82 : height * 0.8;
    const size = portrait ? unit * 0.58 : unit * 0.62;
    const x = portrait ? width / 2 : width * 0.2;
    const pose = poseAt('talk', t, mouths[frame] ?? 'X', 'happy', payload.sceneIndex);
    drawCharacter(ctx, character, x, deskTop + size * 0.16, size, pose, colour, t);
    const deskGradient = ctx.createLinearGradient(0, deskTop, 0, height);
    deskGradient.addColorStop(0, palette.accent);
    deskGradient.addColorStop(1, palette.backgroundAlt);
    ctx.fillStyle = deskGradient;
    ctx.fillRect(0, deskTop, width, height - deskTop);

    const strip = easeOutCubic(phase(t, 0.5, 0.6));
    if (!image || strip <= 0) return;
    const lower = fitText(ctx, headline, { maxWidth: width * 0.8, maxLines: 1, maxSize: unit * 0.045, minSize: unit * 0.025, weight: 700, family: palette.font });
    const stripH = lower.size * 1.9;
    const stripY = deskTop + (height - deskTop - stripH) / 2;
    ctx.globalAlpha = strip;
    ctx.fillStyle = palette.background;
    roundRect(ctx, margin, stripY, (width - margin * 2) * strip, stripH, stripH * 0.25);
    ctx.fill();
    ctx.font = font(700, lower.size, palette.font);
    ctx.fillStyle = palette.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(lower.lines[0] ?? '', margin + lower.size, stripY + stripH / 2);
    ctx.globalAlpha = 1;
  };
};
