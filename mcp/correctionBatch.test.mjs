import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { previewCorrectionBatch, applyCorrectionBatch, recoverCorrectionBatch, previewUndoCorrectionBatch, undoCorrectionBatch } from './correctionBatch.mjs';

const require = createRequire(import.meta.url);
const store = require('../lib/store.cjs');
const server = fileURLToPath(new URL('./server.mjs', import.meta.url));
const sha = (data) => createHash('sha256').update(data).digest('hex');
const original = ['<h1>Un titlu.</h1><p>Un cuvânt de corectat aici.</p>', '<p>Păstrăm sensul corect.</p>'];

function fixture(t) {
  const temp = fs.realpathSync(os.tmpdir());
  const base = fs.mkdtempSync(path.join(temp, 'pneuma-correction-test-'));
  t.after(() => {
    const actual = fs.realpathSync(base);
    assert.equal(path.dirname(actual), temp);
    assert.match(path.basename(actual), /^pneuma-correction-test-/);
    fs.rmSync(actual, { recursive: true, force: true });
  });
  const dir = path.join(base, 'fixture.scribner');
  const p = store.defaultProject('Fixture');
  p.tree[0].children.push({ id: 'a', type: 'text', title: 'Un titlu.' },
    { id: 'folder', type: 'folder', children: [{ id: 'b', type: 'text' }] });
  p.tree[1].children.push({ id: 'r', type: 'text' });
  p.tree[2].children.push({ id: 't', type: 'folder', children: [{ id: 'x', type: 'text' }] });
  store.saveProject(dir, p);
  for (const [id, html] of [['a', original[0]], ['b', original[1]], ['r', original[1]], ['x', original[1]]])
    store.writeDoc(dir, id, 'docs', html);
  const documents = [
    { id: 'a', expected_sha: sha(original[0]), edits: [{ old: 'cuvânt de corectat', new: 'cuvânt & exemplu' }] },
    { id: 'b', expected_sha: sha(original[1]), edits: [{ old: 'sensul corect', new: 'înțelesul' }] },
  ];
  return { dir, base, documents };
}
const journal = (dir, id) => path.join(dir, 'snapshots', '_agent-batches', id);
const manifest = (dir, id) => JSON.parse(fs.readFileSync(path.join(journal(dir, id), 'manifest.json'), 'utf8'));

test('preview has no durable writes; rejects stale, ambiguous, overlapping, heading and out-of-scope', (t) => {
  const { dir, documents } = fixture(t);
  const p = previewCorrectionBatch(dir, documents);
  for (const id of ['r', 'x', 'A', '../a'])
    assert.throws(() => previewCorrectionBatch(dir, [{ ...documents[0], id }]), /Manuscript/);
  const edit = (old, next = 'Revizuit') => ({ old, new: next });
  assert.throws(() => previewCorrectionBatch(dir, [{ ...documents[0], edits: [edit('Un')] }]), /exactly once/);
  assert.throws(() => previewCorrectionBatch(dir, [{ ...documents[0], edits: [edit('Un titlu.')] }]), /paragraph/);
  assert.throws(() => previewCorrectionBatch(dir, [{ ...documents[0], edits: [edit('cuvânt de'), edit('de corectat')] }]), /Overlapping/);
  assert.throws(() => previewCorrectionBatch(dir, documents, { assertUnlocked: () => { throw new Error('Locked'); } }), /Locked/);
  assert.throws(() => applyCorrectionBatch(dir, [{ ...documents[0] }], p.preview_sha), /differs/);
  store.writeDoc(dir, 'b', 'docs', '<p>schimbare externă</p>');
  assert.throws(() => applyCorrectionBatch(dir, documents, p.preview_sha), /Stale SHA/);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'snapshots')), []);
  assert.equal(fs.existsSync(path.join(dir, 'project.json.lock')), false);
  assert.equal(store.readDoc(dir, 'a'), original[0]);
});

test('apply records byte-exact backups and verifies after-hashes, locks once', (t) => {
  const { dir, documents } = fixture(t);
  const p = previewCorrectionBatch(dir, documents);
  const owners = new Set();
  const r = applyCorrectionBatch(dir, documents, p.preview_sha, {
    write(file, data) {
      owners.add(fs.readFileSync(path.join(dir, 'project.json.lock'), 'utf8'));
      store.writeAtomic(file, data);
    }
  });
  assert.equal(owners.size, 1);
  assert.equal(r.status, 'committed');
  assert.match(store.readDoc(dir, 'a'), /<h1>Un titlu\.<\/h1>.*cuvânt &amp; exemplu/);
  assert.equal(manifest(dir, r.batch_id).status, 'committed');
  for (const [i, d] of p.documents.entries()) {
    assert.equal(sha(store.readDoc(dir, d.id)), d.next_sha);
    assert.equal(sha(fs.readFileSync(path.join(journal(dir, r.batch_id), d.id + '.before.html'))), sha(original[i]));
  }
  assert.throws(() => recoverCorrectionBatch(dir, r.batch_id), /not recoverable/);
});

test('failure after writing second document rolls back both and preserves journal', (t) => {
  const { dir, documents } = fixture(t);
  const r = applyCorrectionBatch(dir, documents, previewCorrectionBatch(dir, documents).preview_sha, {
    write(file, data) {
      store.writeAtomic(file, data);
      if (path.basename(file) === 'b.html' && typeof data === 'string') throw new Error('Injected failure');
    }
  });
  assert.equal(r.status, 'rolled_back');
  assert.deepEqual(['a', 'b'].map((id) => store.readDoc(dir, id)), original);
  assert.equal(manifest(dir, r.batch_id).status, 'rolled_back');
});

test('external hash survives; incomplete recovery blocks new batches and supports verified retry', (t) => {
  const { dir, documents } = fixture(t);
  const p = previewCorrectionBatch(dir, documents);
  let generated;
  const r = applyCorrectionBatch(dir, documents, p.preview_sha, {
    write(file, data) {
      if (path.basename(file) === 'a.html') { generated = data; store.writeAtomic(file, data); }
      else {
        store.writeDoc(dir, 'a', 'docs', '<p>Versiune externă</p>');
        throw new Error('Injected failure');
      }
    }
  });
  assert.equal(r.status, 'recovery_required');
  assert.equal(store.readDoc(dir, 'a'), '<p>Versiune externă</p>');
  assert.throws(() => previewCorrectionBatch(dir, documents), /unfinished/);
  assert.equal(recoverCorrectionBatch(dir, r.batch_id).status, 'recovery_required');
  store.writeDoc(dir, 'a', 'docs', generated);
  const recovered = recoverCorrectionBatch(dir, r.batch_id);
  assert.equal(recovered.status, 'rolled_back');
  assert.deepEqual(['a', 'b'].map((id) => store.readDoc(dir, id)), original);
});

test('native MCP stdio read revisions, preview, refuse stale batch, commit exact approved correction', async (t) => {
  const { dir, base, documents } = fixture(t);
  const client = new Client({ name: 'batch-fixture', version: '1' });
  const launch = async (readOnly = false) => {
    const c = readOnly ? new Client({ name: 'batch-fixture-ro', version: '1' }) : client;
    const transport = new StdioClientTransport({ command: process.execPath,
      args: [server, '--project', dir, ...(readOnly ? ['--read-only'] : [])],
      env: { ...process.env, SCRIBNER_PROJECTS: '', SCRIBNER_USER_DATA: base }, stderr: 'pipe' });
    transport.stderr?.resume();
    t.after(() => c.close());
    await c.connect(transport);
    return c;
  };
  await launch();
  const invoke = (name, args, c = client) => c.callTool({ name, arguments: { project: dir, ...args } });
  const read = await invoke('correction_batch_revisions', { ids: ['a', 'b'] });
  assert.equal(JSON.parse(read.content[0].text)[0].expected_sha, documents[0].expected_sha);
  const p = JSON.parse((await invoke('preview_correction_batch', { documents })).content[0].text);
  const stale = await invoke('apply_correction_batch', { documents, preview_sha: '0'.repeat(64) });
  assert.equal(stale.isError, true);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'snapshots')), []);
  const ro = await launch(true);
  assert.equal((await invoke('apply_correction_batch', { documents, preview_sha: p.preview_sha }, ro)).isError, true);
  const committed = await invoke('apply_correction_batch', { documents, preview_sha: p.preview_sha });
  assert.equal(committed.isError ?? false, false, JSON.stringify(committed));
  assert.equal(JSON.parse(committed.content[0].text).status, 'committed');
  assert.equal(sha(store.readDoc(dir, 'a')), p.documents[0].next_sha);
  const batch_id = JSON.parse(committed.content[0].text).batch_id;
  const proof = JSON.parse((await invoke('preview_undo_correction_batch', { batch_id })).content[0].text);
  const undoArgs = { batch_id, undo_preview_sha: proof.undo_preview_sha };
  assert.equal((await invoke('undo_correction_batch', undoArgs, ro)).isError, true);
  const reverted = await invoke('undo_correction_batch', undoArgs);
  assert.equal(reverted.isError ?? false, false, JSON.stringify(reverted));
  assert.equal(JSON.parse(reverted.content[0].text).reverted_batch_id, batch_id);
  assert.deepEqual(['a', 'b'].map((id) => store.readDoc(dir, id)), original);
});

test('undo preflight bound to live hashes, byte-valid backup and exact committed manifest', (t) => {
  const { dir, documents } = fixture(t);
  const r = applyCorrectionBatch(dir, documents, previewCorrectionBatch(dir, documents).preview_sha);
  const root = path.dirname(journal(dir, r.batch_id));
  const before = fs.readdirSync(root);
  const proof = previewUndoCorrectionBatch(dir, r.batch_id);
  const live = store.readDoc(dir, 'b');
  store.writeDoc(dir, 'b', 'docs', '<p>Lucrare ulterioară</p>');
  assert.throws(() => undoCorrectionBatch(dir, r.batch_id, proof.undo_preview_sha), /Verification failed/);
  assert.equal(sha(store.readDoc(dir, 'a')), r.documents[0].next_sha);
  assert.equal(store.readDoc(dir, 'b'), '<p>Lucrare ulterioară</p>');
  store.writeDoc(dir, 'b', 'docs', live);
  const backup = path.join(journal(dir, r.batch_id), 'b.before.html');
  fs.writeFileSync(backup, '<p>Copie deteriorată</p>');
  assert.throws(() => undoCorrectionBatch(dir, r.batch_id, proof.undo_preview_sha), /Verification failed/);
  fs.writeFileSync(backup, original[1]);
  const m = path.join(journal(dir, r.batch_id), 'manifest.json');
  fs.appendFileSync(m, '\n');
  assert.throws(() => undoCorrectionBatch(dir, r.batch_id, proof.undo_preview_sha), /differs from preview/);
  assert.deepEqual(fs.readdirSync(root), before);
  assert.equal(fs.existsSync(path.join(dir, 'project.json.lock')), false);
});

test('interrupted undo restores committed bytes, not pre-commit originals', (t) => {
  const { dir, documents } = fixture(t);
  const r = applyCorrectionBatch(dir, documents, previewCorrectionBatch(dir, documents).preview_sha);
  const proof = previewUndoCorrectionBatch(dir, r.batch_id);
  const postCommit = ['a', 'b'].map((id) => store.readDoc(dir, id));
  const one = undoCorrectionBatch(dir, r.batch_id, proof.undo_preview_sha, {
    write(file, data) {
      store.writeAtomic(file, data);
      if (path.basename(file) === 'b.html' && String(data) === original[1]) throw new Error('Failure restoring original');
    },
  });
  assert.equal(one.status, 'rolled_back');
  assert.equal(manifest(dir, one.batch_id).undo_of, r.batch_id);
  assert.deepEqual(['a', 'b'].map((id) => store.readDoc(dir, id)), postCommit);
  const two = undoCorrectionBatch(dir, r.batch_id, proof.undo_preview_sha, {
    write(file, data) {
      if (path.basename(file) === 'b.html' || String(data) === postCommit[0]) throw new Error('Unavailable storage');
      store.writeAtomic(file, data);
    }
  });
  assert.equal(two.status, 'recovery_required');
  assert.equal(recoverCorrectionBatch(dir, two.batch_id).status, 'rolled_back');
  assert.deepEqual(['a', 'b'].map((id) => store.readDoc(dir, id)), postCommit);
});
