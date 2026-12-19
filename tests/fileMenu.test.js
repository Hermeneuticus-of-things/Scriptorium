import { describe, expect, it, vi } from 'vitest';
import { buildMenuLayout, fileProjectItems, nativeMenuSpec } from '../src/lib/menuLayout.js';
import { DEFAULT_KEYS } from '../src/lib/commands.js';

const label = key => key;
describe('File menu workflow', () => {
  it('uses the actual project list with stable native actions and no synthetic document history', () => {
    const onRecent = vi.fn();
    const rows = fileProjectItems({ label, onRecent, currentDir: 'c', recent: [
      { dir: 'a', title: 'Title A' }, { dir: 'b', title: 'Missing B', missing: true }, { dir: 'c', title: 'Current C' },
    ] });
    expect(rows.map(row => row.label)).toEqual(['menu.fileNewProject', 'menu.fileOpenProject', 'menu.fileRecentProjects']);
    expect(rows[2].submenu.map(row => row.disabled)).toEqual([false, true, true]);
    const native = nativeMenuSpec([{ label: 'File', items: rows }]);
    native.actions[native.spec[0].items[2].items[0].id]();
    expect(onRecent).toHaveBeenCalledWith('a');
    expect(nativeMenuSpec([{ label: 'File', items: rows.slice(2) }]).spec[0].items[0].items[0].id).toBe(native.spec[0].items[2].items[0].id);
  });
  it('keeps Compile and Save direct; conversion stays under Import', () => {
    const ids = ['save', 'saveAs', 'compile', 'import', 'convertScrivProject'];
    const commands = Object.fromEntries(ids.map(id => [id, { id, group: 'file' }]));
    const [file] = buildMenuLayout(commands, { item: id => ({ id, label: id }), label });
    expect(file.group).toBe('file');
    expect(file.items.slice(0, 3).map(x => x.id)).toEqual(['save', 'saveAs', 'compile']);
    expect(file.items[3].submenu.map(x => x.id)).toEqual(['import', 'convertScrivProject']);
    expect(DEFAULT_KEYS).toMatchObject({ save: 'Ctrl+S', saveAs: 'Ctrl+Shift+S', compile: 'Ctrl+Shift+E', newText: 'Ctrl+N', quickSearch: 'Ctrl+O' });
  });
});
