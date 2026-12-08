/**
 * Cartoon backgrounds. `pan` moves the far layers slower than the near
 * ones (parallax) when the character walks.
 */
import type { SKRSContext2D } from '@napi-rs/canvas';
import type { Palette } from '../theme.ts';

export const SETTINGS = ['plain', 'park', 'office', 'space', 'room'] as const;
export type Setting = (typeof SETTINGS)[number];

const wrap = (value: number, span: number): number => ((value % span) + span) % span;

const sky = (ctx: SKRSContext2D, w: number, h: number, top: string, bottom: string): void => {
  const gradient = ctx.createLinearGradient(0, 0, 0, h);
  gradient.addColorStop(0, top);
  gradient.addColorStop(1, bottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
};

const tree = (ctx: SKRSContext2D, x: number, ground: number, size: number): void => {
  ctx.fillStyle = '#7c4a2d';
  ctx.fillRect(x - size * 0.06, ground - size * 0.5, size * 0.12, size * 0.5);
  ctx.fillStyle = '#2f9e44';
  for (const [dx, dy, r] of [[0, -0.75, 0.32], [-0.2, -0.55, 0.24], [0.2, -0.55, 0.24]] as const) {
    ctx.beginPath();
    ctx.arc(x + dx * size, ground + dy * size, r * size, 0, Math.PI * 2);
    ctx.fill();
  }
};

/** Draws the setting and returns the y of the floor line. */
export const drawSetting = (ctx: SKRSContext2D, setting: Setting, w: number, h: number, t: number, pan: number, palette: Palette): number => {
  const ground = h * 0.8;
  const unit = Math.min(w, h);
  switch (setting) {
    case 'park': {
      sky(ctx, w, h, '#7dd3fc', '#e0f2fe');
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(w * 0.85, h * 0.15, unit * 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for (let index = 0; index < 3; index += 1) {
        const x = wrap(w * (0.2 + index * 0.35) + t * unit * 0.02 - pan * 0.2, w + unit * 0.4) - unit * 0.2;
        const y = h * (0.12 + 0.07 * index);
        for (const [dx, r] of [[0, 0.05], [0.05, 0.065], [0.11, 0.045]] as const) {
          ctx.beginPath();
          ctx.arc(x + dx * unit, y, r * unit, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.fillStyle = '#86efac';
      ctx.fillRect(0, ground, w, h - ground);
      for (let index = 0; index < 4; index += 1) {
        tree(ctx, wrap(w * (0.1 + index * 0.3) - pan * 0.6, w + unit * 0.4) - unit * 0.2, ground, unit * 0.45);
      }
      return ground;
    }
    case 'office': {
      sky(ctx, w, h, '#e2e8f0', '#cbd5e1');
      const winX = wrap(w * 0.62 - pan * 0.3, w + unit) - unit * 0.3;
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(winX, h * 0.12, unit * 0.4, unit * 0.32);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = unit * 0.012;
      ctx.strokeRect(winX, h * 0.12, unit * 0.4, unit * 0.32);
      ctx.beginPath();
      ctx.moveTo(winX + unit * 0.2, h * 0.12);
      ctx.lineTo(winX + unit * 0.2, h * 0.12 + unit * 0.32);
      ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(0, ground, w, h - ground);
      const deskX = wrap(w * 0.7 - pan, w + unit) - unit * 0.3;
      ctx.fillStyle = '#a16207';
      ctx.fillRect(deskX, ground - unit * 0.18, unit * 0.5, unit * 0.04);
      ctx.fillRect(deskX + unit * 0.03, ground - unit * 0.14, unit * 0.03, unit * 0.14);
      ctx.fillRect(deskX + unit * 0.44, ground - unit * 0.14, unit * 0.03, unit * 0.14);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(deskX + unit * 0.15, ground - unit * 0.34, unit * 0.22, unit * 0.15);
      return ground;
    }
    case 'space': {
      sky(ctx, w, h, '#020617', '#1e1b4b');
      for (let index = 0; index < 70; index += 1) {
        const x = wrap((index * 7919) % w - pan * 0.1, w);
        const y = (index * 104729) % h;
        ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 2 + index));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x, y, 2 + (index % 3), 2 + (index % 3));
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(w * 0.8 - pan * 0.2, h * 0.25, unit * 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6b7280';
      ctx.fillRect(0, ground, w, h - ground);
      return ground;
    }
    case 'room': {
      sky(ctx, w, h, '#fef3c7', '#fde68a');
      ctx.fillStyle = '#b45309';
      ctx.fillRect(0, ground, w, h - ground);
      const frameX = wrap(w * 0.25 - pan * 0.5, w + unit) - unit * 0.3;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(frameX, h * 0.2, unit * 0.22, unit * 0.16);
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = unit * 0.015;
      ctx.strokeRect(frameX, h * 0.2, unit * 0.22, unit * 0.16);
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.arc(frameX + unit * 0.11, h * 0.2 + unit * 0.08, unit * 0.04, 0, Math.PI * 2);
      ctx.fill();
      return ground;
    }
    default: {
      sky(ctx, w, h, palette.background, palette.backgroundAlt);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(0, ground, w, h - ground);
      return ground;
    }
  }
};
