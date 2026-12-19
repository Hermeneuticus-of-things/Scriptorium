import { describe, expect, it } from 'vitest';
import { compareReadingCheckpoint, makeReadingCheckpoint, planPassageRestore,
  readReadingCheckpoint, saveReadingCheckpoint, splitReadingBlocks } from '../src/lib/readingChanges.js';

const page = (html, extra = {}) => ({ id: 'a', title: 'Same title', html, ...extra });
const compare = (old, next, extra) => compareReadingCheckpoint(makeReadingCheckpoint([page(old)]), [page(next, extra)])[0];

describe('reading changes', () => {
  it('uses stable document IDs and reports add, remove and rename separately', () => {
    const checkpoint = makeReadingCheckpoint([page('<p>same</p>'), page('<p>gone</p>', { id: 'b' })], '2026-12-19');
    const rows = compareReadingCheckpoint(checkpoint, [page('<p>same</p>', { title: 'Renamed' }), page('<p>new</p>', { id: 'c' })]);
    expect(rows.map(x => [x.id, x.kind])).toEqual([['a','changed-document'],['c','new-document'],['b','removed-document']]);
    expect(rows[0]).toMatchObject({ titleChanged: true, passages: [] });
    expect(checkpoint.documents[0].title).toBe('Same title');
  });

  it('restores exactly one of two changed passages, preserving all other bytes and the baseline', () => {
    const before = '<h1>Titlu</h1>\n<p>Vechi &amp; curat.</p>\n<p>Stabil la mijloc.</p>\n<p>Alt vechi.</p>  ';
    const after = '<h1>Titlu</h1>\n<p>Nou &amp; curat.</p>\n<p>Stabil la mijloc.</p>\n<p>Alt nou.</p>  ';
    const row = compare(before, after);
    expect(row.passages).toHaveLength(2);
    expect(row.passages[0]).toMatchObject({ beforeText: 'Vechi & curat.', afterText: 'Nou & curat.', anchor: { text: 'Nou & curat.' } });
    const planned = planPassageRestore(row, row.passages[0]);
    expect(planned.expectedHtml).toBe(after);
    expect(planned.nextHtml).toBe(after.replace('Nou &amp;', 'Vechi &amp;'));
    expect(planPassageRestore(row, row.passages[0], after + '\n')).toBeNull();
    expect(planPassageRestore({ ...row, dirty: true }, row.passages[0])).toBeNull();
  });

  it('handles insertion, deletion and a deleted tail with a nearby anchor', () => {
    const before = '<p>Paragraf stabil.</p><p>Paragraf eliminat.</p>';
    const after = '<p>Paragraf stabil.</p>';
    const row = compare(before, after);
    expect(row.passages[0]).toMatchObject({ kind: 'removed', anchor: { contextOnly: true } });
    expect(planPassageRestore(row, row.passages[0]).nextHtml).toBe(before);
    const inverse = compare(after, before);
    expect(inverse.passages[0].kind).toBe('added');
    expect(planPassageRestore(inverse, inverse.passages[0]).nextHtml).toBe(after);
  });

  it('does not open a guessed occurrence or patch ambiguous HTML', () => {
    const old = '<p>Earlier text.</p><p>Duplicate phrase.</p>';
    const next = '<p>Duplicate phrase.</p><p>Duplicate phrase.</p>';
    const row = compare(old, next);
    expect(row.passages[0].anchor).toBeNull();
    expect(compare(old, '<p>unclosed').ambiguous).toBe(true);
    expect(splitReadingBlocks('<script>window.open("a")</script>')).toBeNull();
    expect(splitReadingBlocks('<p><em>Preserved <strong>nested</strong></em><br></p>').blocks).toHaveLength(1);
    expect(() => makeReadingCheckpoint([page(''), page('')])).toThrow('identificatori');
  });

  it('persists independent baselines keyed by project, and waits for database completion', async () => {
    const rows = new Map(), txnModes = [];
    const db = {
      objectStoreNames: { contains: () => true },
      close: () => {},
      transaction(_store, mode) {
        txnModes.push(mode);
        const tx = {
          objectStore() {
            const schedule = (value) => {
              const req = {};
              queueMicrotask(() => { req.result = value(); tx.oncomplete(); });
              return req;
            };
            return { get: k => schedule(() => rows.get(k)), put: (v,k) => schedule(() => rows.set(k,v)) };
          },
        };
        return tx;
      },
    };
    const factory = { open: () => { const event = { result: db }; queueMicrotask(() => event.onsuccess()); return event; } };
    const checkpoint = makeReadingCheckpoint([page('<p>stored</p>')]);
    await saveReadingCheckpoint('project-a', checkpoint, factory);
    expect(await readReadingCheckpoint('project-b', factory)).toBeNull();
    expect(await readReadingCheckpoint('project-a', factory)).toEqual(checkpoint);
    expect(txnModes).toEqual(['readwrite', 'readonly', 'readonly']);
  });
});
