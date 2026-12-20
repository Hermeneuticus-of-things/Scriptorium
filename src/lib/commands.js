// Command registry helpers: keyboard combos and default shortcuts.
// Shortcuts are user-configurable (settings.shortcuts: {commandId: 'Ctrl+Shift+K'}).

const NAMED = { ' ': 'Space', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc' };

// Normalized combo for a keyboard event, e.g. "Ctrl+Shift+K", "Ctrl+Alt+↓", "F11".
export function keyFromEvent(e) {
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return '';
  const parts = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  let k = NAMED[e.key] || e.key;
  // Option/Alt (macOS) and Shift change the character (Option+R = "®", Shift+5 = "%"): use the
  // physical letter/digit (only then, so AZERTY/Dvorak letters still win) so Ctrl+Alt+R and Ctrl+Shift+5 match the shortcut table.
  const phys = (e.altKey || e.shiftKey) && !/^[a-z0-9]$/i.test(k) && /^(?:Key([A-Z])|Digit(\d))$/.exec(e.code || '');
  if (phys) k = phys[1] || phys[2];
  if (k.length === 1) k = k.toUpperCase();
  parts.push(k);
  return parts.join('+');
}

// Typed key names → the spelling keyFromEvent produces.
const NAMED_INPUT = { up: '↑', down: '↓', left: '←', right: '→', arrowup: '↑', arrowdown: '↓', arrowleft: '←', arrowright: '→', esc: 'Esc', escape: 'Esc', space: 'Space' };

// Normalizes user input like "ctrl + shift + k" to "Ctrl+Shift+K".
export function normalizeCombo(s) {
  if (!s) return '';
  const raw = String(s).split('+').map((p) => p.trim()).filter(Boolean);
  const mods = new Set();
  let key = '';
  for (const p of raw) {
    const l = p.toLowerCase();
    if (l === 'ctrl' || l === 'cmd' || l === 'control') mods.add('Ctrl');
    else if (l === 'alt' || l === 'option') mods.add('Alt');
    else if (l === 'shift') mods.add('Shift');
    else key = p.length === 1 ? p.toUpperCase() : NAMED_INPUT[l] || (/^f\d{1,2}$/.test(l) ? p.toUpperCase() : p);
  }
  return [...['Ctrl', 'Alt', 'Shift'].filter((m) => mods.has(m)), key].filter(Boolean).join('+');
}

export const DEFAULT_KEYS = {
  save: 'Ctrl+S',
  newText: 'Ctrl+N',
  newFolder: 'Ctrl+Shift+N',
  findDoc: 'Ctrl+F',
  findProject: 'Ctrl+Shift+F',
  // Quick Search (aplicația de referință §11.5) omnibox: Ctrl+O keeps the browser
  // address-bar metaphor; Ctrl+G is Go To, Ctrl+K is split. Ctrl+Alt is
  // avoided (AltGr on Romanian layouts).
  quickSearch: 'Ctrl+O',
  composition: 'F11',
  zoomIn: 'Ctrl+=',
  zoomOut: 'Ctrl+-',
  zoomReset: 'Ctrl+0',
  dictate: 'F9',
  speech: 'F8',
  split: 'Ctrl+K',
  splitTitle: 'Ctrl+Shift+K',
  duplicate: 'Ctrl+D',
  // Edit › Find › Find Next / Previous take Ctrl+G; the Go To dialog is Ctrl+J (Ctrl+Alt+G groups in the binder).
  goto: 'Ctrl+J',
  findNext: 'Ctrl+G',
  findPrev: 'Ctrl+Shift+G',
  prevDoc: 'Ctrl+Alt+↑',
  nextDoc: 'Ctrl+Alt+↓',
  merge: 'Ctrl+Shift+M',
  back: 'Alt+←',
  forward: 'Alt+→',
  viewEditor: 'Ctrl+1',
  viewCorkboard: 'Ctrl+2',
  viewOutline: 'Ctrl+3',
  // View > Inspector / Binder. Ctrl+Shift avoids Ctrl+Alt (= AltGr on
  // Romanian and other European layouts, used to type characters).
  toggleInspector: 'Ctrl+Shift+I',
  toggleBinder: 'Ctrl+Shift+B',
  // T1 — Move Focus To (Anexa A.6): F6 ciclarea panourilor, Ctrl+Shift+1..4 ținte directe.
  focusCycle: 'F6',
  focusCycleBack: 'Shift+F6',
  focusEditor: 'Ctrl+Shift+1',
  focusBinder: 'Ctrl+Shift+2',
  focusInspector: 'Ctrl+Shift+3',
  focusAi: 'Ctrl+Shift+4',
  helpFinder: 'Ctrl+Shift+H',
  compile: 'Ctrl+Shift+E',
  quickRef: 'Ctrl+Shift+R',
  snapshot: 'Ctrl+5',
  snapshotTitled: 'Ctrl+Shift+5',
  stats: 'Ctrl+Alt+Shift+I',
  targets: 'Ctrl+Shift+T',
  saveAs: 'Ctrl+Shift+S',
  help: 'F1',
  print: 'Ctrl+P',
  fullScreen: 'Ctrl+Shift+F11',
  revealBinder: 'Ctrl+Alt+R',
  // aplicației de referință Format > Show Ruler is Ctrl+Shift+R, already Quick Reference here.
  toggleRuler: 'Ctrl+Alt+Shift+R',
};

// Effective shortcut for a command; an empty string in settings disables it.
export function shortcutFor(id, settings) {
  const custom = settings && settings.shortcuts ? settings.shortcuts[id] : undefined;
  return custom !== undefined ? custom : DEFAULT_KEYS[id] || '';
}

// Commands whose shortcut collides with another one.
export function conflicts(ids, settings) {
  const seen = new Map();
  const out = new Set();
  for (const id of ids) {
    const k = shortcutFor(id, settings);
    if (!k) continue;
    if (seen.has(k)) {
      out.add(id);
      out.add(seen.get(k));
    } else seen.set(k, id);
  }
  return out;
}

// A command keeps the same identity across toolbar, native menus and contextual menus.
// scope/payload identify the object it acts on; the displayed label is not its identity.
export function commandItem(id, options = {}) {
  if (!id || typeof id !== 'string') throw new Error('Command needs a stable id.');
  return { ...options, id, commandId: id };
}

export function tidyMenuItems(items = []) {
  const out = [];
  for (const item of items) {
    if (!item || (item !== '-' && (item.hidden || (item.disabled && !item.unavailableReason && !item.checked)))) continue;
    if (item === '-') {
      if (out.length && out[out.length - 1] !== '-') out.push(item);
      continue;
    }
    if (item.submenu) {
      const submenu = tidyMenuItems(item.submenu);
      if (submenu.length) out.push({ ...item, submenu });
    } else out.push(item);
  }
  while (out[out.length - 1] === '-') out.pop();
  return out;
}

export function commandGroup(id, label, items) {
  return { id, groupId: id, label, submenu: tidyMenuItems(items) };
}
