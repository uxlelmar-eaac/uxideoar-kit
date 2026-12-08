import { describe, expect, it } from 'vitest';
import type { Avatar, AvatarShot } from '../api/avatars.api';
import { avatarStep, groupShots, isBusy, setShotsOf } from './avatarLabels';

const shot = (
  slot: string,
  group: string,
  status: AvatarShot['status'] = 'review',
): AvatarShot => ({
  id: slot,
  group,
  slot,
  label: slot,
  prompt: '',
  note: null,
  provider: null,
  costUsd: null,
  similarity: null,
  status,
  attempts: 1,
  failureReason: null,
  validation: null,
  approvedAt: null,
  updatedAt: '',
  hasImage: true,
});

const avatar = (over: Partial<Avatar>): Avatar =>
  ({ anchorShotId: null, ready: false, shots: [], ...over }) as Avatar;

describe('avatar labels', () => {
  it('walks anchor → set → ready', () => {
    expect(avatarStep(avatar({}))).toBe('anchor');
    expect(avatarStep(avatar({ anchorShotId: 'a' }))).toBe('set');
    expect(avatarStep(avatar({ anchorShotId: 'a', ready: true }))).toBe('ready');
  });

  it('groups set shots in display order and hides candidates and rejected ones', () => {
    const shots = [
      shot('smile', 'expression'),
      shot('mouth_A', 'mouth'),
      shot('frontal', 'angle'),
      shot('candidate-1', 'candidate'),
      shot('x', 'pose', 'rejected'),
    ];
    const set = setShotsOf(avatar({ shots }));
    expect(groupShots(set).map(entry => entry.group)).toEqual(['angle', 'mouth', 'expression']);
  });

  it('knows busy shots', () => {
    expect(isBusy(shot('a', 'mouth', 'queued'))).toBe(true);
    expect(isBusy(shot('a', 'mouth', 'approved'))).toBe(false);
  });
});
