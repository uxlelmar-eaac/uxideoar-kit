/** Slug for a studio project folder name (Sloth carpetaDeVideo analogue). */
export function slugifyProjectTitle(title: string, prefix = ''): string {
  const base = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const core = base.length > 0 ? base : `video-${Date.now().toString(36)}`;
  return `${prefix}${core}`;
}
