import { afterAll, beforeAll, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const store = require('../lib/store.cjs');
const JSZip = require('jszip');
const sum = bytes => createHash('sha256').update(bytes).digest('hex');
const fingerprint = root => Object.fromEntries(fs.readdirSync(root, { withFileTypes: true })
  .flatMap(e => e.isDirectory()
    ? Object.entries(fingerprint(path.join(root, e.name))).map(([name, hash]) => [e.name + '/' + name, hash])
    : [[e.name, sum(fs.readFileSync(path.join(root, e.name)))]]));
let tmp, dir, writable, reader, folder, visible, excluded, independent, source;

async function connect(readOnly) {
  const client = new Client({ name: 'inspect-compile-fixture', version: '1' });
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [path.resolve('mcp/server.mjs'), '--project', dir, ...(readOnly ? ['--read-only'] : [])],
    stderr: 'ignore',
  }));
  return client;
}
async function call(client, name, args = {}) {
  const res = await client.callTool({ name, arguments: args });
  const result = res.content[0].text;
  if (res.isError) throw Error(result);
  try { return JSON.parse(result); } catch { return result; }
}

beforeAll(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pneuma-compile-inspect-'));
  dir = store.projectDirFor(tmp, 'Fixture');
  store.createProject(dir, 'Fixture', 'novel');
  writable = await connect(false);
  folder = await call(writable, 'create_document', { title: 'Folder', type: 'folder' });
  visible = await call(writable, 'create_document', { title: 'Former title', parent_id: folder.id });
  independent = await call(writable, 'create_document', { title: 'Distinct', parent_id: folder.id });
  excluded = await call(writable, 'create_document', { title: 'Excluded file', parent_id: folder.id });
  source = '<h1><em>Former title</em></h1><p>Reading works.</p>';
  await call(writable, 'write_document', { id: visible.id, format: 'html', content: source });
  await call(writable, 'write_document', { id: independent.id, format: 'html', content: '<h1>Internal heading</h1><p>Separate notion.</p>' });
  await call(writable, 'take_snapshot', { id: visible.id, name: 'Fingerprint stays put' });
  await call(writable, 'set_metadata', { id: visible.id, title: 'Canonical title' });
  await call(writable, 'set_metadata', { id: excluded.id, include_in_compile: false });
  const meta = path.join(dir, 'project.json');
  const p = JSON.parse(fs.readFileSync(meta, 'utf8'));
  p.compile = { ...p.compile, documentTitles: true };
  p.collections = [{ id: 'fixture-collection', name: 'Fixture selection', ids: [visible.id, excluded.id] }];
  fs.writeFileSync(meta, JSON.stringify(p));
  reader = await connect(true);
}, 30000);

afterAll(async () => {
  await reader?.close();
  await writable?.close();
});

it('inspects default and scoped export without touching any fixture file, snapshot or log', async () => {
  const before = fingerprint(tmp);
  const tool = (await reader.listTools()).tools.find(t => t.name === 'inspect_compile');
  expect(tool.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
  expect(tool.inputSchema.properties).not.toHaveProperty('output_path');
  const all = await call(reader, 'inspect_compile', { format: 'html', toc: true });
  expect(all.units.map(u => u.docId)).toEqual(expect.arrayContaining([folder.id, visible.id, independent.id]));
  expect(all.units.map(u => u.docId)).not.toContain(excluded.id);
  expect(all.skipped).toEqual(expect.arrayContaining([expect.objectContaining({ docId: excluded.id, reason: 'not-included' })]));
  const input = { format: 'html', root_id: folder.id, toc: true };
  const manifest = await call(reader, 'inspect_compile', input);
  expect(manifest.units.map(u => u.docId)).toEqual([folder.id, visible.id, independent.id]);
  expect(manifest.units[1]).toMatchObject({
    docId: visible.id, binderTitle: 'Canonical title', sourceSha256: sum(source), depth: 1,
    binderPath: expect.arrayContaining([{ id: folder.id, title: 'Folder' }]),
    sourceHeading: { text: 'Former title', html: '<h1><em>Former title</em></h1>', offset: 0, disposition: 'superseded-by-generated-heading' },
    exportHeading: { text: 'Canonical title', level: 2 },
    generatedTocEntry: { title: 'Canonical title' },
    differences: [{ code: 'SOURCE_H1_DIFFERS_FROM_BINDER', source: 'Former title', binder: 'Canonical title' }],
  });
  expect(manifest.units[1].exportBodyHeading).toBeNull();
  expect(manifest.units[2].exportBodyHeading).toBe('Internal heading');
  expect(manifest.units[2].sourceHeading).toMatchObject({ text: 'Internal heading', disposition: 'not-canonicalized' });
  const selected = await call(reader, 'inspect_compile', { format: 'html', collection_id: 'fixture-collection' });
  expect(selected.units.map(u => u.docId)).toEqual([visible.id]);
  expect(await call(reader, 'inspect_compile', { format: 'html', ids: [excluded.id], toc: false })).toMatchObject({
    units: [{ docId: excluded.id }], toc: { mode: 'disabled', entries: [] },
  });
  await expect(call(reader, 'inspect_compile', { format: 'html', collection_id: 'absent' })).rejects.toThrow('absent');
  await expect(call(reader, 'compile', { format: 'html' })).rejects.toThrow('--read-only');
  expect(fingerprint(tmp)).toEqual(before);
  const out = path.join(tmp, 'actual.html');
  await call(writable, 'compile', { ...input, output_path: out });
  const html = fs.readFileSync(out, 'utf8');
  expect(html).not.toContain('Former title');
  expect(html).toContain('<h1>Internal heading</h1>');
  for (const e of manifest.toc.entries) expect(html).toContain('href="#' + e.id + '">' + e.title + '</a>');
});

it('matches EPUB navigation even when normal ToC is off, and does not report phantom screenplay ToC', async () => {
  const input = { format: 'epub', root_id: folder.id, toc: false };
  const manifest = await call(reader, 'inspect_compile', input);
  expect(manifest.toc.mode).toBe('epub-navigation');
  expect(manifest.toc.entries.some(e => e.title === 'Canonical title')).toBe(true);
  const out = path.join(tmp, 'actual.epub');
  await call(writable, 'compile', { ...input, output_path: out });
  const zip = await JSZip.loadAsync(fs.readFileSync(out));
  const html = await zip.file('OEBPS/nav.xhtml').async('string');
  for (const e of manifest.toc.entries) expect(html).toContain('href="' + e.href + '">' + e.title + '</a>');
  const script = await call(reader, 'inspect_compile', { format: 'fountain', root_id: folder.id, toc: true });
  expect(script.toc).toEqual({ mode: 'not-emitted-by-writer', title: null, entries: [] });
});
