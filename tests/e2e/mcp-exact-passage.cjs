// End to end over the same stdio interface as external MCP clients; no GUI/network.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createHash } = require('node:crypto');
const store = require('../../lib/store.cjs');
const server = path.resolve(__dirname, '../../mcp/server.mjs');
const sha = value => createHash('sha256').update(value).digest('hex');
const fingerprint = root => Object.fromEntries(fs.readdirSync(root, { recursive: true, withFileTypes: true })
  .map(e => path.join(e.parentPath, e.name)).sort().map(p => [path.relative(root, p), fs.lstatSync(p).isDirectory() ? null : sha(fs.readFileSync(p))]));

test('exact passage: stdio scopes, read-only plans, byte compare, native snapshots and audit', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'pneuma-mcp-passage-'));
  const root = path.join(temp, 'Fixture.scribner');
  const profile = path.join(temp, 'profile');
  const hidden = path.join(temp, 'Unscoped.scribner');
  fs.mkdirSync(profile); store.createProject(hidden, 'Hidden', 'blank');
  fs.writeFileSync(path.join(profile, 'settings.json'), JSON.stringify({ recent: [root] }));
  const book = store.createProject(root, 'Fixture', 'blank');
  const doc = store.newNode('text', 'Chapter');
  const locked = store.newNode('text', 'Locked');
  locked.locked = true;
  const peer = store.newNode('text', 'Collaboration lock');
  const trash = store.newNode('text', 'Trashed');
  const absent = store.newNode('text', 'Missing on disk');
  book.tree.find(n => n.root === 'draft').children = [doc, locked, peer, absent];
  book.tree.find(n => n.root === 'trash').children = [trash];
  store.saveProject(root, book);
  const old = 'Ținta unică';
  const revised = 'Ținta revizuită & păstrată';
  const before = '\uFEFF<p data-hidden="PRIVATE ATTR">Prefix &amp; <strong><span data-comment="PRIVATE COMMENT" class="comment">' + old +
    '</span></strong></p>\r\n<!-- PRIVATE HTML COMMENT -->\r\n<p>Duplicat Duplicat &amp;</p>';
  const expected = before.replace(old, 'Ținta revizuită &amp; păstrată');
  store.writeDoc(root, doc.id, 'docs', before);
  store.writeDoc(root, doc.id, 'notes', '<p>PRIVATE NOTES</p>');
  for (const n of [locked, peer, trash]) store.writeDoc(root, n.id, 'docs', '<p>Ținta unică</p>');
  fs.mkdirSync(path.join(root, 'team'));
  fs.writeFileSync(path.join(root, 'team', 'presence-fixture.json'), JSON.stringify({
    who: 'Writer', machine: 'fixture', locks: [peer.id], time: new Date().toISOString(),
  }));

  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
  const { StdioClientTransport } = await import('@modelcontextprotocol/sdk/client/stdio.js');
  const clients = [];
  async function connect(...extra) {
    const client = new Client({ name: 'exact-passage-fixture', version: '1' });
    clients.push(client);
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [server, ...extra], stderr: 'pipe',
      env: { ...process.env, SCRIBNER_PROJECTS: '', SCRIBNER_USER_DATA: profile } }));
    return client;
  }
  async function call(client, name, args) {
    const res = await client.callTool({ name, arguments: args });
    assert.ok(!res.isError, res.content?.[0]?.text);
    return JSON.parse(res.content[0].text);
  }
  async function refuse(client, name, args, rule) {
    const res = await client.callTool({ name, arguments: args });
    assert.ok(res.isError, JSON.stringify(res));
    assert.match(res.content[0].text, rule);
  }
  try {
    const full = await connect('--project', root);
    const verifier = await connect('--project', root);
    const ro = await connect('--project', root, '--read-only');
    const anonymous = await connect('--project', root, '--anonymize');
    const recent = await connect();
    const tools = Object.fromEntries((await full.listTools()).tools.map(row => [row.name, row]));
    assert.equal(tools.passage_document_revision.annotations.readOnlyHint, true);
    assert.equal(tools.preview_exact_passage.annotations.readOnlyHint, true);
    assert.equal(tools.apply_exact_passage.annotations.destructiveHint, true);
    const key = { project: root, id: doc.id };
    const plan = { ...key, expected_sha256: sha(before), old_fragment: old, new_fragment: revised };
    const asApply = { ...plan, proposed_sha256: sha(expected) };
    const start = fingerprint(temp);
    assert.deepEqual(await call(ro, 'passage_document_revision', key), { id: doc.id, sha256: sha(before), bytes: Buffer.byteLength(before) });
    const preview = await call(ro, 'preview_exact_passage', plan);
    assert.deepEqual(preview, {
      id: doc.id, before_sha256: sha(before), proposed_sha256: sha(expected),
      before_bytes: Buffer.byteLength(before), proposed_bytes: Buffer.byteLength(expected), matches: 1, applied: false,
    });
    for (const noExposure of [/PRIVATE/, /Ținta/]) assert.doesNotMatch(JSON.stringify(preview), noExposure);
    assert.deepEqual(fingerprint(temp), start, 'read/preview have no write effects');
    await refuse(ro, 'apply_exact_passage', asApply, /doar-citire/);
    await refuse(recent, 'passage_document_revision', key, /scope/);
    await refuse(anonymous, 'passage_document_revision', key, /anonymized/);
    await refuse(full, 'passage_document_revision', { ...key, project: hidden }, /explicit scope/);
    await refuse(full, 'passage_document_revision', { ...key, id: trash.id }, /existing manuscript/);
    await refuse(full, 'passage_document_revision', { ...key, id: absent.id }, /ENOENT/);
    for (const [parts, reason] of [
      [{ expected_sha256: '0'.repeat(64) }, /revision has changed/],
      [{ proposed_sha256: '0'.repeat(64) }, /differs from/],
      [{ old_fragment: 'absent phrase' }, /exactly once/],
      [{ old_fragment: 'Duplicat' }, /exactly once/],
      [{ old_fragment: 'PRIVATE ATTR' }, /single native HTML text node/],
      [{ old_fragment: 'PRIVATE HTML COMMENT' }, /single native HTML text node/],
      [{ old_fragment: 'amp;' }, /exactly once/],
      [{ old_fragment: 'Duplicat &amp;' }, /markup or character/],
      [{ old_fragment: 'PRIVATE COMMENT' }, /single native HTML text node/],
      [{ new_fragment: old }, /no change/],
      [{ id: locked.id }, /locked/],
      [{ id: peer.id }, /blocat de Writer/],
    ]) await refuse(full, 'apply_exact_passage', { ...asApply, ...parts }, reason);
    assert.deepEqual(fingerprint(temp), start, 'all rejects must leave snapshot, log, project and text unchanged');

    const applyResults = await Promise.all([full, verifier].map(c => c.callTool({ name: 'apply_exact_passage', arguments: asApply })));
    assert.equal(applyResults.filter(x => !x.isError).length, 1, JSON.stringify(applyResults));
    assert.match(applyResults.find(x => x.isError).content[0].text, /revision has changed/);
    const result = JSON.parse(applyResults.find(x => !x.isError).content[0].text);
    assert.equal(result.audit_status, 'applied');
    assert.equal(result.after_sha256, sha(expected));
    assert.equal(store.readDoc(root, doc.id), expected, 'preserve BOM, CRLF, tags, comments and other bytes');
    assert.equal(store.readDoc(root, doc.id, 'notes'), '<p>PRIVATE NOTES</p>');
    const snapshots = store.listSnapshots(root, doc.id);
    assert.equal(snapshots.length, 1);
    assert.equal(snapshots[0].html, before);
    assert.equal(snapshots[0].file, result.snapshot.file);
    const auditText = fs.readFileSync(path.join(root, 'agent-log.jsonl'), 'utf8');
    assert.doesNotMatch(auditText, /PRIVATE|Ținta/);
    const audit = auditText.trim().split('\n').map(line => JSON.parse(line));
    assert.deepEqual(audit.map(x => x.phase), ['prepared', 'applied']);
    assert.ok(audit.every(x => x.operation === result.operation && x.snapshot === result.snapshot.file));
    const nativeUndo = await full.callTool({ name: 'restore_snapshot', arguments: { ...key, file: result.snapshot.file } });
    assert.ok(!nativeUndo.isError, JSON.stringify(nativeUndo));
    assert.equal(store.readDoc(root, doc.id), before);
  } finally {
    await Promise.allSettled(clients.map(c => c.close()));
  }
});
