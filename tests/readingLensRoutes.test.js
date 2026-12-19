import { describe, expect, it, vi } from 'vitest';
import { buildMenuLayout } from '../src/lib/menuLayout.js';
import { readingLensItems } from '../src/lib/readingLenses.js';

describe('Reading lenses and inspection commands stay distinct', () => {
  const t = k => k;
  it('preserves independent dim, highlight and intensity states', () => {
    const setView = vi.fn();
    const lenses = readingLensItems({ t, setView, view: { focus: 'dialogue' } });
    const run = name => lenses.find(item => item.label === 'ui.formatBar.' + name).action();
    for (const name of ['focus_dialogue', 'focus_paragraph', 'focus_sentence', 'curPara', 'curLine', 'fade_strong']) run(name);
    expect(setView.mock.calls).toEqual([
      [{ focus: 'off' }], [{ focus: 'paragraph' }], [{ focus: 'sentence' }],
      [{ currentParagraph: true }], [{ currentLine: true }], [{ fadeOpacity: 0.1 }],
    ]);
  });
  it('keeps one route per panel and does not mix in project statistics', () => {
    const registry = {
      linguisticFocus: { id: 'linguisticFocus', group: 'view' },
      dialogueFocus: { id: 'dialogueFocus', group: 'view' },
      wordFrequency: { id: 'wordFrequency', group: 'project' },
    };
    const layout = buildMenuLayout(registry, {
      label: t, item: id => ({ id, label: id }),
      append: { 'menu.reading': readingLensItems({ t, setView: () => {} }) },
    });
    const view = layout.find(menu => menu.group === 'view');
    expect(view.items.flatMap(x => x.id || [])).toEqual([]);
    const reading = view.items.find(x => x.menuKey === 'menu.reading');
    expect(reading.submenu.flatMap(x => x.id || [])).toEqual(['linguisticFocus', 'dialogueFocus']);
    expect(layout.find(menu => menu.group === 'project').items.map(x => x.id)).toEqual(['wordFrequency']);
  });
});
