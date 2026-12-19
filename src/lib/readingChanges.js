import { diffArrays } from 'diff';

const voidTags = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
const rawTags = new Set(['script', 'style', 'textarea', 'title', 'iframe', 'xmp', 'plaintext']);
const token = /<!--[\s\S]*?-->|<\/?[A-Za-z][A-Za-z0-9:-]*(?:\s+(?:"[^"]*"|'[^']*'|[^'"<>])*)?\s*\/?>/gu;

// Tokenize only explicitly balanced top-level blocks. Refuse ambiguous HTML instead of
// letting the browser silently repair it, since a restore must leave all other bytes intact.
export function splitReadingBlocks(value) {
  const html = String(value ?? '');
  const blocks = [], stack = [];
  let last = 0, start = 0;
  for (const match of html.matchAll(token)) {
    const between = html.slice(last, match.index);
    if (!stack.length ? /\S/u.test(between) : between.includes('<')) return null;
    const raw = match[0];
    last = match.index + raw.length;
    if (raw.startsWith('<!--')) {
      if (!stack.length) {
        blocks.push({ from: start, to: last, raw: html.slice(start, last) });
        start = last;
      }
      continue;
    }
    const tag = /^<\/?([\w:-]+)/u.exec(raw)[1].toLowerCase();
    if (rawTags.has(tag)) return null;
    if (raw.startsWith('</')) {
      if (stack.pop() !== tag) return null;
    } else if (!voidTags.has(tag)) {
      // HTML ignores '/>' on non-void tags; don't guess where a block actually ends.
      if (raw.endsWith('/>')) return null;
      stack.push(tag);
    }
    if (!stack.length) {
      blocks.push({ from: start, to: last, raw: html.slice(start, last) });
      start = last;
    }
  }
  if (stack.length || /\S/u.test(html.slice(last))) return null;
  return { html, blocks, tailFrom: start };
}

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…' };
function textOf(html) {
  // Plain text preview only: don't parse into live DOM or fetch embedded resources.
  return String(html).replace(token, m => /^<(?:\/?(?:p|div|li|h[1-6]|blockquote|td|tr)\b|br\b)/iu.test(m) ? ' ' : '')
    .replace(/&(#x[\da-f]+|#\d+|[a-z][a-z\d]*);/giu, (original, entity) => {
      if (entity[0] !== '#') return entities[entity.toLowerCase()] ?? original;
      const isHex = entity[1].toLowerCase() === 'x';
      const n = parseInt(entity.slice(isHex ? 2 : 1), isHex ? 16 : 10);
      return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : original;
    }).replace(/\s+/gu, ' ').trim();
}

function passageAnchor(split, i) {
  const block = split?.blocks[i];
  if (!block) return null;
  const texts = split.texts ??= split.blocks.map(b => textOf(b.raw));
  const text = texts[i];
  // Opening through text search is safe only when the visible cue is unambiguous in this document.
  if (!text || text.length < 4 || /&[a-z][a-z\d]*;/iu.test(text) || texts.filter(t => t.includes(text)).length !== 1) return null;
  const allText = texts.join(' ');
  const hits = allText.split(text).length - 1;
  if (hits !== 1) return null;
  return { text, html: block.raw, occurrence: 1, index: i };
}

function diffPassages(oldHtml, currentHtml) {
  const before = splitReadingBlocks(oldHtml), after = splitReadingBlocks(currentHtml);
  if (!before || !after) return null;
  const from = before.blocks.map(x => x.raw), to = after.blocks.map(x => x.raw);
  const diff = diffArrays(from, to, { maxEditLength: 1600 });
  if (!diff) return null;
  const edits = [];
  let oi = 0, ni = 0, pending = null;
  const finish = () => {
    if (!pending) return;
    const { oldAt, newAt } = pending;
    const beforeHtml = from.slice(oldAt, oi).join('');
    const afterHtml = to.slice(newAt, ni).join('');
    const start = after.blocks[newAt]?.from ?? after.tailFrom;
    const end = after.blocks[ni - 1]?.to ?? start;
    const stop = ni === newAt ? start : end;
    const exact = ni > newAt ? passageAnchor(after, newAt) : null;
    const near = passageAnchor(after, ni) ?? passageAnchor(after, newAt - 1);
    const anchor = exact ?? (near && { ...near, contextOnly: true });
    edits.push({
      key: 'h' + oldAt + ':' + newAt, kind: !beforeHtml ? 'added' : !afterHtml ? 'removed' : 'edited',
      beforeHtml, afterHtml, beforeText: textOf(beforeHtml), afterText: textOf(afterHtml),
      from: start, to: stop, anchor,
    });
    pending = null;
  };
  for (const p of diff) {
    if (!(p.added || p.removed)) {
      finish();
      oi += p.count; ni += p.count;
    } else {
      pending ??= { oldAt: oi, newAt: ni };
      if (p.added) ni += p.count;
      if (p.removed) oi += p.count;
    }
  }
  finish();
  return edits.length ? edits : null;
}

export function makeReadingCheckpoint(documents, markedAt = new Date().toISOString()) {
  const rows = new Map();
  for (const d of documents) {
    if (!d || typeof d.id !== 'string' || !d.id || typeof d.html !== 'string' || rows.has(d.id)) {
      throw new Error('Documente incomplete sau identificatori repetați.');
    }
    rows.set(d.id, { id: d.id, title: String(d.title ?? ''), html: d.html });
  }
  return { schema: 1, markedAt, documents: [...rows.values()] };
}

export function compareReadingCheckpoint(checkpoint, documents) {
  if (!checkpoint) return [];
  if (checkpoint.schema !== 1 || !Array.isArray(checkpoint.documents)) throw new Error('Reper de lectură incompatibil.');
  const old = new Map(makeReadingCheckpoint(checkpoint.documents).documents.map(d => [d.id, d]));
  const live = makeReadingCheckpoint(documents).documents;
  const results = [], dirtyIds = new Set(documents.filter(d => d.dirty).map(d => d.id));
  for (const now of live) {
    const then = old.get(now.id);
    old.delete(now.id);
    const dirty = dirtyIds.has(now.id);
    if (!then) { results.push({ id: now.id, title: now.title, kind: 'new-document', dirty, passages: [] }); continue; }
    if (now.html === then.html && now.title === then.title) continue;
    const titleChanged = now.title !== then.title;
    const passages = now.html === then.html ? [] : diffPassages(then.html, now.html);
    results.push({ id: now.id, title: now.title, previousTitle: then.title, titleChanged, kind: 'changed-document',
      dirty, passages: passages ?? [], ambiguous: passages === null, currentHtml: now.html });
  }
  for (const then of old.values()) results.push({ id: then.id, title: then.title, kind: 'removed-document', passages: [] });
  return results;
}

// Immutable, single-range replacement. The caller must independently verify the live disk
// bytes, loaded editor bytes and dirty state at commit time, using expectedHtml as CAS precondition.
export function planPassageRestore(row, change, currentHtml = row?.currentHtml) {
  if (!row || row.dirty || !row.passages?.includes(change) || typeof currentHtml !== 'string' || currentHtml !== row.currentHtml ||
      !Number.isSafeInteger(change.from) || !Number.isSafeInteger(change.to) ||
      change.from < 0 || change.to < change.from || change.to > currentHtml.length ||
      currentHtml.slice(change.from, change.to) !== change.afterHtml) return null;
  return {
    id: row.id, expectedHtml: currentHtml,
    nextHtml: currentHtml.slice(0, change.from) + change.beforeHtml + currentHtml.slice(change.to),
    change,
  };
}

const DB = 'pneuma-reading-checkpoints';
const STORE = 'projects';

function checkpointAccess(projectKey, value, factory) {
  if (typeof projectKey !== 'string' || !projectKey.trim() || !factory) {
    return Promise.reject(new Error('Spațiul local pentru reperul de lectură este indisponibil.'));
  }
  return new Promise((resolve, reject) => {
    const opening = factory.open(DB, 1);
    opening.onupgradeneeded = () => {
      if (!opening.result.objectStoreNames.contains(STORE)) opening.result.createObjectStore(STORE);
    };
    opening.onerror = () => reject(opening.error);
    opening.onblocked = () => reject(new Error('Spațiul de repere este blocat de altă fereastră.'));
    opening.onsuccess = () => {
      const db = opening.result;
      try {
        const tx = db.transaction(STORE, value === undefined ? 'readonly' : 'readwrite');
        const store = tx.objectStore(STORE);
        const req = value === undefined ? store.get(projectKey) : store.put(value, projectKey);
        tx.oncomplete = () => { const result = value === undefined ? req.result ?? null : value; db.close(); resolve(result); };
        tx.onabort = tx.onerror = () => { db.close(); reject(tx.error ?? req.error); };
      } catch (e) { db.close(); reject(e); }
    };
  });
}
export const readReadingCheckpoint = (key, factory = globalThis.indexedDB) => checkpointAccess(key, undefined, factory);
export const saveReadingCheckpoint = (key, checkpoint, factory = globalThis.indexedDB) => checkpointAccess(key, checkpoint, factory);
