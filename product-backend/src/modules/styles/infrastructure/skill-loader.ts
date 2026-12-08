import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const SKILLS_ROOT = join(__dirname, '..', 'skills');

/** Reads an embedded skill playbook by skill folder name. */
export function loadSkillMarkdown(skillId: string): string | null {
  const path = join(SKILLS_ROOT, skillId, 'SKILL.md');
  if (!existsSync(path)) {
    return null;
  }
  return readFileSync(path, 'utf8');
}

export function loadVideoBaseDoc(name: 'FORMATO.md' | 'VOZ.md' | 'ESCENAS.md'): string | null {
  const path = join(SKILLS_ROOT, 'video-base', name);
  if (!existsSync(path)) {
    return null;
  }
  return readFileSync(path, 'utf8');
}
