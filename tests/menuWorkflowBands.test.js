import { describe, expect, it, vi } from 'vitest';
import { buildMenuLayout, nativeMenuSpec } from '../src/lib/menuLayout.js';

const label = key => 'T ' + key;
const run = vi.fn();
const registry = {
  project: ['history', 'stats', 'targets', 'projectSettings', 'keywords', 'wordFrequency', 'customProject'],
  document: ['snapshotManager', 'stripNotationProject', 'snapshot', 'merge', 'split', 'customDocument'],
  edit: ['findNext', 'quickSearch', 'selectSentence', 'selectWord', 'findDoc', 'customEdit'],
  view: ['zoomIn', 'pageFull', 'viewOutline', 'linguisticFocus', 'toggleBinder', 'viewEditor', 'customView'],
};
const commands = Object.fromEntries(Object.entries(registry).flatMap(([group, ids]) =>
  ids.map(id => [id, { id, group, label: label('cmd.' + id) }])));
const item = id => ({ id, label: commands[id].label, shortcut: 'Ctrl+1', action: run });
const groups = buildMenuLayout(commands, { label, item, extras: {
  project: [{ ...item('stats'), id: undefined }, '-', { ...item('history'), id: undefined }],
  document: [{ label: label('cmd.findDoc'), shortcut: 'Ctrl+F', action: run }],
  edit: [{ label: label('ui.menu.selectAll'), shortcut: 'Ctrl+A', action: run }],
}});
const group = id => groups.find(x => x.group === id);
const order = (id) => group(id).items.map(x => x.menuKey || x.id || x.label || x);

describe('Workflow bands preserve actions and clarify order', () => {
  it('orders Project administration before targets, statistics and history', () => {
    expect(order('project')).toEqual(['projectSettings', '-', 'keywords', '-', 'customProject', '-',
      'targets', label('cmd.stats'), 'wordFrequency', label('cmd.history')]);
  });
  it('orders document work before versioning, with safe fallback for custom items', () => {
    expect(order('document')).toEqual([label('cmd.findDoc'), 'split', 'merge', '-',
      'stripNotationProject', 'customDocument', '-', 'menu.snapshots']);
  });
  it('puts selection then search together without dropping a shortcut or command', () => {
    expect(order('edit')).toEqual(['customEdit', '-', label('ui.menu.selectAll'), 'menu.select', '-', 'menu.find', 'quickSearch']);
    const { spec, actions } = nativeMenuSpec([group('edit')]);
    const selectAll = spec[0].items.find(x => x.label === label('ui.menu.selectAll'));
    expect(selectAll.key).toBe('Ctrl+A');
    expect(actions[selectAll.id]).toBe(run);
    expect(spec[0].items.find(x => x.label === label('menu.find')).items.map(x => x.id)).toEqual(['findDoc', 'findNext']);
  });
  it('keeps existing one-level View groups, empty bands invisible, and AI off', () => {
    expect(order('view')).toEqual(['viewEditor', 'viewOutline', '-', 'linguisticFocus', 'pageFull', 'zoomIn', '-', 'toggleBinder', 'customView']);
    expect(groups.some(x => x.group === 'ai')).toBe(false);
  });
});
