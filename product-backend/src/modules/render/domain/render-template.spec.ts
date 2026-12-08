import {
  DEFAULT_RENDER_TEMPLATE_ID,
  RENDER_TEMPLATES,
  fallbackRenderTemplate,
  findRenderTemplate,
} from './render-template';

describe('render template catalog', () => {
  it('exposes distinct templates, each with a usable frame', () => {
    const ids = RENDER_TEMPLATES.map((template) => template.id);

    expect(new Set(ids).size).toBe(ids.length);
    expect(RENDER_TEMPLATES.length).toBeGreaterThanOrEqual(3);

    for (const template of RENDER_TEMPLATES) {
      expect(template.name.length).toBeGreaterThan(0);
      expect(template.description.length).toBeGreaterThan(0);
      expect(template.frame.width).toBeGreaterThan(0);
      expect(template.frame.height).toBeGreaterThan(0);
      expect(template.frame.fontSize).toBeGreaterThan(0);
      expect(template.frame.maxCharsPerLine).toBeGreaterThan(8);
      expect(template.frame.maxLines).toBeGreaterThan(0);
    }
  });

  it('keeps the default template inside the catalog', () => {
    expect(findRenderTemplate(DEFAULT_RENDER_TEMPLATE_ID)).not.toBeNull();
    expect(fallbackRenderTemplate().id).toBe(DEFAULT_RENDER_TEMPLATE_ID);
  });

  it('covers the four shapes the product promises', () => {
    const horizontal = findRenderTemplate('explainer-horizontal');
    const vertical = findRenderTemplate('vertical-reel');
    const square = findRenderTemplate('quote-card');
    const portrait = findRenderTemplate('feed-portrait');

    expect(horizontal?.frame.width).toBeGreaterThan(horizontal!.frame.height);
    expect(vertical?.frame.height).toBeGreaterThan(vertical!.frame.width);
    expect(square?.frame.width).toBe(square?.frame.height);
    expect(portrait?.frame.width).toBe(1080);
    expect(portrait?.frame.height).toBe(1350);
    expect(portrait!.frame.height).toBeGreaterThan(portrait!.frame.width);
    expect(portrait!.frame.height / portrait!.frame.width).toBeCloseTo(5 / 4, 5);
    expect(portrait!.frame.height / portrait!.frame.width).not.toBeCloseTo(16 / 9, 1);
  });

  it('answers null for an unknown id instead of guessing', () => {
    expect(findRenderTemplate('no-existe')).toBeNull();
  });
});
