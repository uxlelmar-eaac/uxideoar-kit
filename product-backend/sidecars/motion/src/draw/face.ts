/**
 * Eyes, brows and mouth shared by every character rig. The mouth draws the
 * nine lip-sync shapes; the eyes carry the mood and blink.
 */
import type { SKRSContext2D } from '@napi-rs/canvas';
import type { Viseme } from '../lipsync.ts';

export const MOODS = ['happy', 'surprised', 'thinking', 'sad'] as const;
export type Mood = (typeof MOODS)[number];

const INK = '#1f1a17';
const MOUTH_INSIDE = '#5b1a1a';
const TONGUE = '#e46a6a';

export const drawMouth = (ctx: SKRSContext2D, viseme: Viseme, x: number, y: number, w: number, mood: Mood): void => {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = Math.max(2, w * 0.08);
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  const open = (rw: number, rh: number, tongue = false, teeth = false): void => {
    ctx.fillStyle = MOUTH_INSIDE;
    ctx.beginPath();
    ctx.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (teeth) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-rw * 0.7, -rh * 0.9, rw * 1.4, rh * 0.45);
    }
    if (tongue) {
      ctx.fillStyle = TONGUE;
      ctx.beginPath();
      ctx.ellipse(0, rh * 0.45, rw * 0.6, rh * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  switch (viseme) {
    case 'A':
      ctx.beginPath();
      ctx.moveTo(-w * 0.35, 0);
      ctx.lineTo(w * 0.35, 0);
      ctx.stroke();
      break;
    case 'B':
      open(w * 0.38, w * 0.12, false, true);
      break;
    case 'C':
      open(w * 0.4, w * 0.22, true);
      break;
    case 'D':
      open(w * 0.46, w * 0.36, true, true);
      break;
    case 'E':
      open(w * 0.3, w * 0.26);
      break;
    case 'F':
      open(w * 0.16, w * 0.16);
      break;
    case 'G':
      open(w * 0.36, w * 0.14, false, true);
      ctx.strokeStyle = INK;
      ctx.beginPath();
      ctx.moveTo(-w * 0.3, w * 0.05);
      ctx.lineTo(w * 0.3, w * 0.05);
      ctx.stroke();
      break;
    case 'H':
      open(w * 0.38, w * 0.24);
      ctx.fillStyle = TONGUE;
      ctx.beginPath();
      ctx.ellipse(0, -w * 0.08, w * 0.22, w * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    default: {
      const curve = mood === 'sad' ? -1 : mood === 'surprised' ? 0 : 1;
      if (mood === 'surprised') {
        open(w * 0.12, w * 0.14);
        break;
      }
      ctx.beginPath();
      ctx.moveTo(-w * 0.3, 0);
      ctx.quadraticCurveTo(0, w * 0.22 * curve, w * 0.3, 0);
      ctx.stroke();
    }
  }
  ctx.restore();
};

/** Two eyes `gap` apart; `blink` 1 is fully closed, `look` shifts the pupils (-1..1). */
export const drawEyes = (
  ctx: SKRSContext2D,
  x: number,
  y: number,
  gap: number,
  size: number,
  mood: Mood,
  blink: number,
  look: number,
): void => {
  for (const side of [-1, 1]) {
    const ex = x + (side * gap) / 2;
    const open = Math.max(0.08, 1 - blink) * (mood === 'surprised' ? 1.25 : 1);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.5, size * 0.12);
    ctx.beginPath();
    ctx.ellipse(ex, y, size * 0.55, size * 0.7 * open, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (open > 0.2) {
      const lookY = mood === 'thinking' ? -size * 0.25 : 0;
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(ex + look * size * 0.2, y + lookY, size * 0.28 * Math.min(1, open), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex + look * size * 0.2 + size * 0.1, y + lookY - size * 0.1, size * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(2, size * 0.16);
    ctx.lineCap = 'round';
    ctx.beginPath();
    const browY = y - size * (mood === 'surprised' ? 1.25 : 1.0);
    const tilt = mood === 'sad' ? -side * size * 0.2 : mood === 'thinking' && side === 1 ? -size * 0.3 : side * size * 0.05;
    ctx.moveTo(ex - size * 0.45, browY - tilt);
    ctx.lineTo(ex + size * 0.45, browY + tilt);
    ctx.stroke();
  }
};

/** Eyes close for a few frames every three seconds or so, never in sync between characters. */
export const blinkAt = (t: number, seed: number): number => {
  const period = 2.8 + (seed % 3) * 0.6;
  const local = (t + seed * 0.37) % period;
  return local < 0.12 ? Math.sin((local / 0.12) * Math.PI) : 0;
};
