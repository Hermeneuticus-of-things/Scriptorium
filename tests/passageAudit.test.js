import { describe, expect, it } from 'vitest';
import { createObservation, parseAuditJsonl, reanchorObservation, resolvePassage, reviewObservation } from '../src/lib/passageAudit.js';

const doc = { id: 'one-01', title: 'Cartea', text: 'Prima frază. Ada spune ceva. Ultima frază.', version: 'v1' };
const input = { docId: doc.id, quote: 'Ada spune ceva.', prefix: 'fraza. ', suffix: ' Ultima', note: 'Verifică agentul.' };
const make = (extra = {}, d = doc) => createObservation({ ...input, ...extra }, d, { id: 'obs-1', at: '2026-12-19' });

describe('passage audit', () => {
  it('creates an observation beside the manuscript and returns exact navigation offsets', () => {
    const row = make({ prefix: 'frază. ' });
    expect(row).toMatchObject({ id: 'obs-1', docId: doc.id, decision: 'open', version: 'v1', contextRequired: false });
    expect(resolvePassage(row, doc)).toEqual({ state: 'anchored', start: 13, end: 28 });
    expect(resolvePassage(row, { ...doc, id: 'another' })).toEqual({ state: 'unavailable' });
  });

  it('keeps verdict on unrelated changes and makes changed quote stale without discarding history', () => {
    const row = reviewObservation(make(), 'kept', doc, { at: 't' });
    const moved = { ...doc, version: 'v2', text: 'Un rând înainte.\n' + doc.text + ' Altă propoziție.' };
    expect(resolvePassage(row, moved).state).toBe('anchored');
    expect(row).toMatchObject({ decision: 'kept', reviewedVersion: 'v1' });
    const changed = { ...moved, text: moved.text.replace('Ada spune ceva.', 'Ada îl avertizează.') };
    expect(resolvePassage(row, changed).state).toBe('missing');
    expect(() => reviewObservation(row, 'corrected', changed)).toThrow('Reverifică');
    const fresh = reanchorObservation(row, { quote: 'Ada îl avertizează.', version: 'v2' }, changed, { at: 't2' });
    expect(fresh).toMatchObject({
      decision: 'open', version: 'v2', quote: 'Ada îl avertizează.',
      previousAnchor: { quote: 'Ada spune ceva.', decision: 'kept', reviewedVersion: 'v1' },
    });
    expect(reviewObservation(fresh, 'corrected', changed)).toMatchObject({ decision: 'corrected', reviewedVersion: 'v2' });
  });

  it('requires context for duplicates and never reassigns the anchor silently after deleting the original', () => {
    const duplicate = { ...doc, text: 'Una: Ana vorbește. Două: Ana vorbește.' };
    const sel = { quote: 'Ana vorbește.', prefix: 'Două: ', suffix: '' };
    expect(() => make({ ...sel, prefix: '' }, duplicate)).toThrow();
    const row = make(sel, duplicate);
    expect(row.contextRequired).toBe(true);
    expect(resolvePassage(row, duplicate).state).toBe('anchored');
    expect(resolvePassage(row, { ...duplicate, text: 'Una: Ana vorbește.' }).state).toBe('context_changed');
    expect(resolvePassage(row, { ...duplicate, text: duplicate.text + ' Două: Ana vorbește.' }).state).toBe('ambiguous');
  });

  it('does not trust stale selections, alien IDs or verdicts embedded in imports', () => {
    expect(() => make({ version: 'v0' })).toThrow('altă versiune');
    const good = { docId: doc.id, quote: input.quote, note: 'Un șir: <script>text</script>', decision: 'corrected', command: 'ignored' };
    const [row] = parseAuditJsonl(JSON.stringify(good), [doc], { idFor: i => 'test-' + i });
    expect(row).toMatchObject({ id: 'test-1', note: good.note, decision: 'open' });
    expect(row).not.toHaveProperty('command');
    expect(() => parseAuditJsonl(JSON.stringify(good) + '\n' + JSON.stringify({ ...good, docId: 'other' }), [doc])).toThrow('Linia 2');
    expect(() => parseAuditJsonl(JSON.stringify({ ...good, version: 'v0' }), [doc])).toThrow('Linia 1');
    expect(() => parseAuditJsonl(' '.repeat(512 * 1024 + 1), [doc])).toThrow();
  });
});

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import PassageAuditPanel from '../src/components/PassageAuditPanel.jsx';

it('renders stale decisions as historical, disables revising the missing passage, and escapes imported markup', () => {
  const prior = reviewObservation(make(), 'kept', doc);
  const markup = renderToStaticMarkup(React.createElement(PassageAuditPanel, {
    entries: [{ ...prior, note: '<script>ignored</script>' }], documents: [{ ...doc, text: 'Different.' }],
    activeDocumentId: doc.id, onChange() {}, onNavigate() {}, language: 'en',
  }));
  expect(markup).toContain('Review required: passage changed or missing');
  expect(markup).toContain('Previous decision: Wording kept');
  expect(markup).toContain('disabled="">Go to passage');
  expect(markup).toContain('&lt;script&gt;ignored&lt;/script&gt;');
  expect(markup).not.toContain('<script>');
});
it('requires known version for versioned imports, but accepts exact unversioned quotes while hashing', () => {
  const unset = { ...doc, version: undefined };
  const entry = { docId: doc.id, quote: input.quote, note: 'Original' };
  expect(() => parseAuditJsonl(JSON.stringify({ ...entry, version: doc.version }), [unset])).toThrow('Versiunea curentă');
  expect(parseAuditJsonl(JSON.stringify(entry), [unset])[0]).toMatchObject({ version: '', decision: 'open' });
});

it('imports only exact, uniquely anchored OPEN Karma entries against current SHA, with questions as plain evidence', () => {
  const sha = 'a'.repeat(64), current = { ...doc, version: sha };
  const entry = { doc: doc.id, sentence: input.quote, questions: ['Cine acționează?', 'Ce dovedește efectul?'], state: 'OPEN', version: sha };
  const [row] = parseAuditJsonl(JSON.stringify(entry), [current]);
  expect(row).toMatchObject({ docId: doc.id, quote: input.quote, version: sha, decision: 'open', evidence: entry.questions.join('\n') });
  expect(() => parseAuditJsonl(JSON.stringify({ ...entry, state: 'PASS' }), [current])).toThrow('OPEN');
  expect(() => parseAuditJsonl(JSON.stringify({ ...entry, status: 'PASS' }), [current])).toThrow('OPEN');
  expect(() => parseAuditJsonl(JSON.stringify({ ...entry, doc: doc.title }), [current])).toThrow();
  expect(() => parseAuditJsonl(JSON.stringify(entry), [{ ...current, text: doc.text + ' ' + input.quote }])).toThrow('univoc');
  expect(() => parseAuditJsonl(JSON.stringify({ ...entry, version: 'b'.repeat(64) }), [current])).toThrow('diferă');
});
it('imports the native Karma DE_REVIZUIT profile only with the CTX anchor identity and live version', () => {
  const sha = '1'.repeat(64), anchorSha = 'fedcba0123456789abcd' + '2'.repeat(44);
  const current = { ...doc, version: sha };
  const entry = {
    doc: doc.id, sentence: input.quote, questions: ['Cine acționează?'],
    status: 'DE_REVIZUIT', id: 'CTX-' + anchorSha.slice(0, 20), anchorSha, version: sha,
    motiv: '<script>ignored</script>', propozitie_noua: 'Nicio modificare automată',
  };
  const parse = row => parseAuditJsonl(JSON.stringify(row), [current]);
  const [row] = parse(entry);
  expect(row).toMatchObject({ docId: doc.id, decision: 'open', quote: input.quote, evidence: 'Cine acționează?' });
  expect(row.id).not.toBe(entry.id);
  expect(row).not.toHaveProperty('motiv');
  expect(() => parse({ ...entry, id: 'CTX-unrelated' })).toThrow('CTX');
  expect(() => parse({ ...entry, anchorSha: '2'.repeat(64) })).toThrow('CTX');
  expect(() => parse({ ...entry, decision: 'PASS' })).toThrow('CTX');
});