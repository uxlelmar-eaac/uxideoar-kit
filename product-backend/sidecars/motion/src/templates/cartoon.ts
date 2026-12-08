/**
 * 2D cartoon: a vector character in a setting, acting (talk, wave, jump,
 * point, walk) and moving its mouth with the scene narration. Props float
 * around it and the spec's line appears in a speech bubble.
 */
import type { SKRSContext2D } from '@napi-rs/canvas';
import { CHARACTERS, drawCharacter, type Pose } from '../draw/characters.ts';
import { blinkAt, MOODS, type Mood } from '../draw/face.ts';
import { drawIcon } from '../draw/icons.ts';
import { easeInOutSine, easeOutBack, fitText, font, phase, roundRect, wordsShown } from '../draw/kit.ts';
import { drawSetting, SETTINGS } from '../draw/settings.ts';
import { mouthTrack, type Viseme } from '../lipsync.ts';
import { specChoice, specText, specTexts } from '../payload.ts';
import type { FrameContext, Template } from '../render.ts';

export const ACTIONS = ['talk', 'wave', 'jump', 'point', 'walk'] as const;
export type Action = (typeof ACTIONS)[number];

/** Body pose of an action at time t; the mouth and the eyes come from outside. */
export const poseAt = (action: Action, t: number, mouth: Viseme, mood: Mood, seed: number): Pose => {
  const talking = mouth !== 'X';
  const gesture = talking ? Math.sin(t * 2.4) * 0.25 : 0;
  const breath = 1 + Math.sin(t * 2.2) * 0.012;
  const base = { mouth, mood, blink: blinkAt(t, seed), look: Math.sin(t * 0.7) * 0.4, stride: 0, squash: breath };
  switch (action) {
    case 'wave':
      return { ...base, leftArm: 0.25, rightArm: 2.4 + Math.sin(t * 9) * 0.45 };
    case 'jump': {
      const cycle = (t % 1.4) / 1.4;
      const squash = cycle < 0.15 ? 1 - 0.12 * Math.sin((cycle / 0.15) * Math.PI) : breath;
      return { ...base, leftArm: 1.2 + gesture, rightArm: 1.2 - gesture, squash };
    }
    case 'point':
      return { ...base, leftArm: 0.25 + gesture * 0.5, rightArm: 1.65 + Math.sin(t * 3) * 0.06, look: 0.8 };
    case 'walk':
      return { ...base, leftArm: 0.35 + Math.sin(t * 7) * 0.4, rightArm: 0.35 - Math.sin(t * 7) * 0.4, stride: Math.sin(t * 7) };
    default:
      return { ...base, leftArm: 0.35 + gesture, rightArm: 0.5 + Math.abs(gesture) * 1.6 };
  }
};

/** Height of the jump arc at time t for the jump action. */
export const jumpLift = (action: Action, t: number): number => {
  if (action !== 'jump') return 0;
  const cycle = (t % 1.4) / 1.4;
  return cycle < 0.15 ? 0 : Math.sin(((cycle - 0.15) / 0.85) * Math.PI);
};

export const speechBubble = (
  ctx: SKRSContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  tailX: number,
  tailY: number,
  size: number,
  family: string,
  alpha: number,
): void => {
  if (!text || alpha <= 0) return;
  const fitted = fitText(ctx, text, { maxWidth: maxWidth * 0.86, maxLines: 4, maxSize: size, minSize: size * 0.55, weight: 700, family });
  const boxW = Math.min(maxWidth, Math.max(...fitted.lines.map((line) => ctx.measureText(line).width)) + fitted.size * 1.6);
  const boxH = fitted.lineHeight * fitted.lines.length + fitted.size * 1.1;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#1f1a17';
  ctx.lineWidth = Math.max(2, size * 0.08);
  roundRect(ctx, x, y, boxW, boxH, boxH * 0.3);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + boxW * 0.25, y + boxH - ctx.lineWidth);
  ctx.lineTo(tailX, tailY);
  ctx.lineTo(x + boxW * 0.42, y + boxH - ctx.lineWidth);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + boxW * 0.25 + ctx.lineWidth, y + boxH - ctx.lineWidth * 2.5, boxW * 0.17 - ctx.lineWidth * 2, ctx.lineWidth * 2);
  ctx.font = font(700, fitted.size, family);
  ctx.fillStyle = '#1f1a17';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  fitted.lines.forEach((line, row) => ctx.fillText(line, x + fitted.size * 0.8, y + fitted.size * 0.55 + row * fitted.lineHeight));
  ctx.restore();
};

export const cartoonTemplate: Template = async ({ payload, palette, frameCount }) => {
  const character = specChoice(payload.spec, 'character', CHARACTERS, 'blob');
  const mood = specChoice(payload.spec, 'mood', MOODS, 'happy');
  const action = specChoice(payload.spec, 'action', ACTIONS, 'talk');
  const setting = specChoice(payload.spec, 'setting', SETTINGS, 'plain');
  const props = specTexts(payload.spec, 'props', 3, 20);
  const speech = specText(payload.spec, 'speech', 90);
  const mouths = await mouthTrack(payload.audio?.data ?? null, payload.framesPerSecond, frameCount);
  const colour = palette.series[payload.sceneIndex % palette.series.length];

  return ({ ctx, width, height, t, frame, duration }: FrameContext) => {
    const unit = Math.min(width, height);
    const portrait = height > width;
    const walkSpan = width * 0.5;
    const walkP = action === 'walk' ? easeInOutSine(phase(t, 0, duration)) : 0;
    const pan = walkP * walkSpan;
    const ground = drawSetting(ctx, setting, width, height, t, pan, palette);
    const size = unit * (portrait ? 0.52 : 0.6);
    const homeX = portrait ? width / 2 : width * 0.32;
    const x = action === 'walk' ? width * 0.2 + walkP * width * 0.25 : homeX;
    const enter = easeOutBack(phase(t, 0, 0.5));
    const lift = jumpLift(action, t) * size * 0.25;
    const pose = poseAt(action, t, mouths[frame] ?? 'X', mood, payload.sceneIndex);
    ctx.save();
    ctx.globalAlpha = Math.min(1, enter * 1.5);
    drawCharacter(ctx, character, x, ground - lift + (1 - enter) * size * 0.3, size, pose, colour, t);
    ctx.restore();

    props.forEach((name, index) => {
      const p = easeOutBack(phase(t, 0.4 + index * 0.35, 0.5));
      if (p <= 0) return;
      const px = portrait ? width * (0.2 + 0.3 * index) : width * (0.62 + 0.13 * index);
      const py = (portrait ? height * 0.3 : height * 0.55) + Math.sin(t * 2 + index) * unit * 0.02;
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(px, py, unit * 0.075 * p, 0, Math.PI * 2);
      ctx.fill();
      drawIcon(ctx, name, px, py, unit * 0.1 * p, palette.series[(index + 2) % palette.series.length]);
    });

    if (speech) {
      const shown = wordsShown(speech, t, 0.4, Math.min(duration * 0.8, 0.4 + speech.split(/\s+/u).length * 0.32));
      const bubbleW = portrait ? width * 0.8 : width * 0.42;
      const bx = portrait ? width * 0.1 : Math.min(width - bubbleW - unit * 0.05, x + size * 0.3);
      const by = portrait ? height * 0.08 : height * 0.1;
      speechBubble(ctx, shown, bx, by, bubbleW, x + size * 0.1, ground - lift - size * 0.85, unit * 0.05, palette.handFont, shown ? 1 : 0);
    }
  };
};
