/**
 * Vector character rigs. Each character is a body, two arms with an
 * angle each, legs that swing when walking, and the shared face. Sizes are
 * relative to `size` (the character's height) so one rig fits any frame.
 */
import type { SKRSContext2D } from '@napi-rs/canvas';
import type { Viseme } from '../lipsync.ts';
import { drawEyes, drawMouth, type Mood } from './face.ts';

export const CHARACTERS = ['blob', 'robot', 'kid', 'cat'] as const;
export type Character = (typeof CHARACTERS)[number];

export interface Pose {
  readonly mouth: Viseme;
  readonly mood: Mood;
  readonly blink: number;
  readonly look: number;
  /** Arm angles in radians from hanging down; positive raises the arm outward. */
  readonly leftArm: number;
  readonly rightArm: number;
  /** Leg swing (-1..1) while walking. */
  readonly stride: number;
  /** Vertical squash (1 = rest) for jumps and breathing. */
  readonly squash: number;
}

const INK = '#1f1a17';

const limb = (ctx: SKRSContext2D, x: number, y: number, length: number, angle: number, width: number, colour: string, hand: string): void => {
  const ex = x + Math.sin(angle) * length;
  const ey = y + Math.cos(angle) * length;
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(ex, ey);
  ctx.stroke();
  ctx.fillStyle = hand;
  ctx.beginPath();
  ctx.arc(ex, ey, width * 0.75, 0, Math.PI * 2);
  ctx.fill();
};

const outline = (ctx: SKRSContext2D, size: number): void => {
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(2, size * 0.012);
  ctx.stroke();
};

const blob = (ctx: SKRSContext2D, size: number, pose: Pose, colour: string): void => {
  const w = size * 0.38;
  const h = size * 0.46;
  limb(ctx, -w * 0.9, -h, size * 0.22, -pose.leftArm, size * 0.05, colour, colour);
  limb(ctx, w * 0.9, -h, size * 0.22, pose.rightArm, size * 0.05, colour, colour);
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(-w, 0);
  ctx.bezierCurveTo(-w * 1.15, -h * 1.6, w * 1.15, -h * 1.6, w, 0);
  ctx.quadraticCurveTo(0, h * 0.12, -w, 0);
  ctx.fill();
  outline(ctx, size);
  drawEyes(ctx, 0, -h * 0.95, w * 0.7, size * 0.06, pose.mood, pose.blink, pose.look);
  drawMouth(ctx, pose.mouth, 0, -h * 0.55, size * 0.16, pose.mood);
};

const robot = (ctx: SKRSContext2D, size: number, pose: Pose, colour: string): void => {
  const bodyW = size * 0.42;
  const bodyH = size * 0.34;
  const headW = size * 0.38;
  const headH = size * 0.3;
  const legSwing = pose.stride * size * 0.05;
  ctx.fillStyle = '#64748b';
  ctx.fillRect(-bodyW * 0.3 + legSwing, -size * 0.14, size * 0.07, size * 0.14);
  ctx.fillRect(bodyW * 0.3 - size * 0.07 - legSwing, -size * 0.14, size * 0.07, size * 0.14);
  limb(ctx, -bodyW / 2, -size * 0.44, size * 0.24, -pose.leftArm, size * 0.045, '#94a3b8', '#475569');
  limb(ctx, bodyW / 2, -size * 0.44, size * 0.24, pose.rightArm, size * 0.045, '#94a3b8', '#475569');
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.roundRect(-bodyW / 2, -size * 0.14 - bodyH, bodyW, bodyH, size * 0.04);
  ctx.fill();
  outline(ctx, size);
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.roundRect(-headW / 2, -size * 0.14 - bodyH - headH - size * 0.02, headW, headH, size * 0.06);
  ctx.fill();
  outline(ctx, size);
  const headTop = -size * 0.14 - bodyH - headH - size * 0.02;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.moveTo(0, headTop);
  ctx.lineTo(0, headTop - size * 0.07);
  ctx.stroke();
  ctx.fillStyle = pose.mouth === 'X' ? '#f87171' : '#4ade80';
  ctx.beginPath();
  ctx.arc(0, headTop - size * 0.08, size * 0.025, 0, Math.PI * 2);
  ctx.fill();
  drawEyes(ctx, 0, headTop + headH * 0.38, headW * 0.45, size * 0.05, pose.mood, pose.blink, pose.look);
  drawMouth(ctx, pose.mouth, 0, headTop + headH * 0.72, size * 0.14, pose.mood);
};

const kid = (ctx: SKRSContext2D, size: number, pose: Pose, colour: string): void => {
  const skin = '#f2c6a0';
  const legSwing = pose.stride * 0.4;
  limb(ctx, -size * 0.06, -size * 0.32, size * 0.3, -legSwing, size * 0.06, '#334155', '#111827');
  limb(ctx, size * 0.06, -size * 0.32, size * 0.3, legSwing, size * 0.06, '#334155', '#111827');
  limb(ctx, -size * 0.15, -size * 0.6, size * 0.24, -pose.leftArm, size * 0.05, colour, skin);
  limb(ctx, size * 0.15, -size * 0.6, size * 0.24, pose.rightArm, size * 0.05, colour, skin);
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(-size * 0.16, -size * 0.62);
  ctx.lineTo(size * 0.16, -size * 0.62);
  ctx.lineTo(size * 0.19, -size * 0.3);
  ctx.lineTo(-size * 0.19, -size * 0.3);
  ctx.closePath();
  ctx.fill();
  outline(ctx, size);
  const headY = -size * 0.79;
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(0, headY, size * 0.17, 0, Math.PI * 2);
  ctx.fill();
  outline(ctx, size);
  ctx.fillStyle = '#3f2a1d';
  ctx.beginPath();
  ctx.arc(0, headY - size * 0.03, size * 0.175, Math.PI * 1.05, Math.PI * 1.95);
  ctx.quadraticCurveTo(size * 0.05, headY - size * 0.1, -size * 0.17, headY - size * 0.02);
  ctx.fill();
  drawEyes(ctx, 0, headY + size * 0.01, size * 0.13, size * 0.04, pose.mood, pose.blink, pose.look);
  drawMouth(ctx, pose.mouth, 0, headY + size * 0.09, size * 0.11, pose.mood);
};

const cat = (ctx: SKRSContext2D, size: number, pose: Pose, colour: string, t: number): void => {
  ctx.strokeStyle = colour;
  ctx.lineWidth = size * 0.05;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(size * 0.18, -size * 0.12);
  ctx.quadraticCurveTo(size * 0.42, -size * 0.2, size * 0.36 + Math.sin(t * 3) * size * 0.06, -size * 0.45);
  ctx.stroke();
  const legSwing = pose.stride * size * 0.04;
  ctx.fillStyle = colour;
  for (const x of [-size * 0.12 + legSwing, size * 0.06 - legSwing]) {
    ctx.beginPath();
    ctx.roundRect(x, -size * 0.14, size * 0.07, size * 0.14, size * 0.03);
    ctx.fill();
  }
  limb(ctx, -size * 0.16, -size * 0.36, size * 0.16, -pose.leftArm, size * 0.05, colour, colour);
  limb(ctx, size * 0.16, -size * 0.36, size * 0.16, pose.rightArm, size * 0.05, colour, colour);
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.ellipse(0, -size * 0.28, size * 0.2, size * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();
  outline(ctx, size);
  const headY = -size * 0.6;
  ctx.beginPath();
  ctx.moveTo(-size * 0.2, headY - size * 0.05);
  ctx.lineTo(-size * 0.17, headY - size * 0.28);
  ctx.lineTo(-size * 0.04, headY - size * 0.17);
  ctx.lineTo(size * 0.04, headY - size * 0.17);
  ctx.lineTo(size * 0.17, headY - size * 0.28);
  ctx.lineTo(size * 0.2, headY - size * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, headY, size * 0.22, size * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();
  outline(ctx, size);
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1, size * 0.006);
  for (const side of [-1, 1]) {
    for (const dy of [-0.01, 0.02]) {
      ctx.beginPath();
      ctx.moveTo(side * size * 0.1, headY + size * 0.06);
      ctx.lineTo(side * size * 0.3, headY + size * (0.03 + dy));
      ctx.stroke();
    }
  }
  drawEyes(ctx, 0, headY - size * 0.03, size * 0.16, size * 0.045, pose.mood, pose.blink, pose.look);
  ctx.fillStyle = '#f472b6';
  ctx.beginPath();
  ctx.arc(0, headY + size * 0.045, size * 0.02, 0, Math.PI * 2);
  ctx.fill();
  drawMouth(ctx, pose.mouth, 0, headY + size * 0.1, size * 0.1, pose.mood);
};

/** Draws the character standing on (x, baseY), `size` tall, facing the viewer. */
export const drawCharacter = (
  ctx: SKRSContext2D,
  character: Character,
  x: number,
  baseY: number,
  size: number,
  pose: Pose,
  colour: string,
  t: number,
): void => {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(x, baseY + size * 0.01, size * 0.28 * (2 - pose.squash), size * 0.035, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(x, baseY);
  ctx.scale(2 - pose.squash, pose.squash);
  if (character === 'robot') robot(ctx, size, pose, colour);
  else if (character === 'kid') kid(ctx, size, pose, colour);
  else if (character === 'cat') cat(ctx, size, pose, colour, t);
  else blob(ctx, size, pose, colour);
  ctx.restore();
};
