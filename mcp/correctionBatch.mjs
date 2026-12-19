import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const store = require('../lib/store.cjs');
const sha = (data) => createHash('sha256').update(data).digest('hex');
const digest = /^[a-f0-9]{64}$/;
const idPattern = /^(?!-+$)(?!(?:con|prn|aux|nul|com\d|lpt\d)$)[a-z0-9-]{1,100}$/i;
const batchPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const maxBytes = 2 * 1024 * 1024;
const maxDocs = 20;
const maxEdits = 100;
const rootName = '_agent-batches';
const htmlMeta = /[<&>]/;
const escapeText = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function safePath(dir, ...parts) {
  let current = dir;
  for (const part of parts) {
    current = path.join(current, part);
    const st = fs.lstatSync(current, { throwIfNoEntry: false });
    if (st?.isSymbolicLink()) throw new Error('Unsupported symlink/junction: ' + part);
  }
  return current;
}

function allowedDocs(dir) {
  safePath(dir, 'project.json');
  const { tree } = store.loadProject(dir, { readOnly: true });
  const result = new Map();
  function visit(nodes, draft = false) {
    for (const node of nodes ?? []) {
      const inDraft = node.root ? node.root === 'draft' : draft;
      const key = String(node.id).toLowerCase();
      const allowed = inDraft && !node.root && node.type === 'text';
      result.set(key, result.has(key) ? null : allowed ? node.id : null);
      visit(node.children, inDraft);
    }
  }
  visit(tree);
  return result;
}

function documentPath(dir, allowed, id) {
  if (typeof id !== 'string' || !idPattern.test(id) || allowed.get(id.toLowerCase()) !== id)
    throw new Error('Expected exact ID of a text document in Manuscript: ' + id);
  const file = safePath(dir, 'docs', id + '.html');
  const st = fs.lstatSync(file);
  if (!st.isFile() || st.nlink !== 1 || st.size > maxBytes)
    throw new Error('Unsupported document file: ' + id);
  return file;
}

function textSpans(html) {
  // Scan exact HTML offsets, not rendered text. Only prose paragraphs and simple
  // inline markup are supported; HTML attributes, comments and headings are not.
  const allowed = new Set(['p', 'a', 'abbr', 'b', 'bdi', 'bdo', 'cite', 'code', 'del', 'em',
    'i', 'ins', 'kbd', 'mark', 'q', 's', 'samp', 'small', 'span', 'strong', 'sub', 'sup', 'u', 'var']);
  const opaque = new Set(['script', 'style', 'textarea', 'title', 'template', 'svg', 'math']);
  const voidTags = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
    'link', 'meta', 'param', 'source', 'track', 'wbr']);
  const token = /<!--[\s\S]*?-->|<!doctype(?:[^>"']|"[^"]*"|'[^']*')*>|<\/?[a-z][a-z0-9:-]*(?:[^<>"']|"[^"]*"|'[^']*')*>|[^<]+/gyis;
  const stack = [];
  const spans = [];
  let pos = 0;
  while (pos < html.length) {
    token.lastIndex = pos;
    const match = token.exec(html);
    if (!match) throw new Error('Unsupported HTML; use document editor for this correction');
    const t = match[0];
    const end = token.lastIndex;
    if (t[0] !== '<') {
      const p = stack.lastIndexOf('p');
      if (p >= 0 && !stack.some((n) => opaque.has(n)) && stack.slice(p).every((n) => allowed.has(n)))
        spans.push([pos, end]);
    } else if (!t.startsWith('<!')) {
      const name = t.match(/^<\/?([a-z][a-z0-9:-]*)/i)[1].toLowerCase();
      if (t.startsWith('</')) {
        if (stack.pop() !== name) throw new Error('Unsupported unbalanced HTML');
      } else if (!voidTags.has(name)) {
        stack.push(name);
      }
    }
    pos = end;
  }
  if (stack.length) throw new Error('Unsupported unbalanced HTML');
  return spans;
}

function plan(dir, changes, assertUnlocked) {
  if (!Array.isArray(changes) || !changes.length || changes.length > maxDocs)
    throw new Error('Expected between 1 and ' + maxDocs + ' documents');
  const allowed = allowedDocs(dir);
  const ids = new Set();
  return changes.map(({ id, expected_sha, edits }) => {
    const file = documentPath(dir, allowed, id);
    if (ids.has(id.toLowerCase())) throw new Error('Duplicate document: ' + id);
    ids.add(id.toLowerCase());
    assertUnlocked(dir, id);
    if (typeof expected_sha !== 'string' || !digest.test(expected_sha)) throw new Error('Invalid expected SHA-256: ' + id);
    const bytes = fs.readFileSync(file);
    if (bytes.length > maxBytes || sha(bytes) !== expected_sha) throw new Error('Stale SHA-256: ' + id);
    const html = bytes.toString('utf8');
    if (!Buffer.from(html).equals(bytes)) throw new Error('Non-UTF8 document: ' + id);
    if (!Array.isArray(edits) || !edits.length || edits.length > maxEdits)
      throw new Error('Invalid correction count: ' + id);
    const spans = textSpans(html);
    const offsets = edits.map(({ old, new: replacement }) => {
      if (typeof old !== 'string' || !old.trim() || old.length > 20000 || htmlMeta.test(old) ||
          typeof replacement !== 'string' || Buffer.from(replacement).toString('utf8') !== replacement || replacement.length > 20000 || replacement === old ||
          /[\u0000-\u0008\u000B-\u001F]/.test(replacement))
        throw new Error('Invalid or unchanged plain-text edit: ' + id);
      const start = html.indexOf(old);
      // Count anywhere, even outside eligible spans: an apparently unique
      // prose occurrence cannot silently override an ambiguous literal anchor.
      if (start < 0 || html.indexOf(old, start + 1) >= 0)
        throw new Error('Anchor must occur exactly once: ' + id);
      const end = start + old.length;
      const containing = spans.find(([a, b]) => a <= start && end <= b);
      if (!containing) throw new Error('Anchor must lie in one paragraph text span: ' + id);
      const [a, b] = containing;
      // Refuse to cut through an escaped entity (e.g. &nbsp; or &#160;).
      for (const m of html.slice(a, b).matchAll(/&(?:#[xX][0-9a-fA-F]+|#\d+|[A-Za-z][A-Za-z0-9]+);/g)) {
        const s = a + m.index, e = s + m[0].length;
        if (start < e && end > s) throw new Error('Anchor intersects an HTML entity: ' + id);
      }
      return { start, end, old, new: replacement };
    }).sort((a, b) => a.start - b.start);
    let cursor = 0;
    let next = '';
    for (const e of offsets) {
      if (e.start < cursor) throw new Error('Overlapping anchors: ' + id);
      next += html.slice(cursor, e.start) + escapeText(e.new);
      cursor = e.end;
    }
    next += html.slice(cursor);
    if (next === html) throw new Error('Combined edits are a no-op: ' + id);
    if (Buffer.byteLength(next) > maxBytes) throw new Error('Batch result exceeds document size cap: ' + id);
    return { id, file, before: bytes, next, expected_sha, next_sha: sha(next), edits: offsets };
  });
}

const previewRows = (rows) => rows.map(({ id, expected_sha, next_sha, edits }) =>
  ({ id, expected_sha, next_sha, edits }));
const preview = (dir, rows) => {
  const documents = previewRows(rows);
  return { preview_sha: sha(JSON.stringify([fs.realpathSync(dir), documents])), documents };
};

function verifiedRead(file, expected) {
  const bytes = fs.readFileSync(file);
  if (sha(bytes) !== expected) throw new Error('Verification failed: ' + path.basename(file));
  return bytes;
}

function journal(dir, batchId) {
  if (!batchPattern.test(batchId ?? '')) throw new Error('Invalid batch ID');
  return safePath(dir, 'snapshots', rootName, batchId);
}

function writeManifest(folder, manifest) {
  store.writeAtomic(path.join(folder, 'manifest.json'), JSON.stringify(manifest, null, 2));
}

const failText = (e) => String(e?.message ?? e);

function lockGuard(dir) {
  const file = safePath(dir, 'project.json.lock');
  const owner = fs.readFileSync(file, 'utf8');
  return () => {
    if (fs.readFileSync(file, 'utf8') !== owner) throw new Error('Project lock lost');
    const now = new Date();
    fs.utimesSync(file, now, now);
  };
}

function restore(dir, batchId, folder, manifest, { assertUnlocked, write, guard }) {
  const allowed = allowedDocs(dir);
  const failures = [];
  for (const row of [...manifest.documents].reverse()) {
    const { id, expected_sha, next_sha } = row;
    try {
      guard();
      const file = documentPath(dir, allowed, id);
      const current = sha(fs.readFileSync(file));
      if (current === expected_sha) continue;
      if (current !== next_sha) throw new Error('Unexpected live SHA; preserved external version');
      assertUnlocked(dir, id);
      const before = verifiedRead(safePath(folder, id + '.before.html'), expected_sha);
      verifiedRead(file, next_sha);
      write(file, before);
      verifiedRead(file, expected_sha);
    } catch (e) {
      failures.push({ id, error: failText(e) });
    }
  }
  for (const row of manifest.documents) {
    try {
      verifiedRead(documentPath(dir, allowed, row.id), row.expected_sha);
    } catch (e) {
      if (!failures.some((x) => x.id === row.id)) failures.push({ id: row.id, error: failText(e) });
    }
  }
  const status = failures.length ? 'recovery_required' : 'rolled_back';
  try {
    guard();
    writeManifest(folder, { ...manifest, status, failures });
  } catch (e) {
    return { status: 'recovery_required', batch_id: batchId, failures,
      journal_error: failText(e), documents_restored: failures.length === 0 };
  }
  return { status, batch_id: batchId, failures };
}

function assertBatchSupported(dir, checkPending = true) {
  if (fs.existsSync(safePath(dir, 'team')))
    throw new Error('Correction batches are not supported on team projects');
  if (!checkPending) return;
  const root = safePath(dir, 'snapshots', rootName);
  if (!fs.existsSync(root)) return;
  for (const id of fs.readdirSync(root)) {
    if (!batchPattern.test(id)) continue;
    const file = safePath(root, id, 'manifest.json');
    if (!fs.existsSync(file)) continue; // interrupted before any document write was possible
    const { status } = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (status === 'prepared' || status === 'recovery_required')
      throw new Error('Restore unfinished correction batch first: ' + id);
  }
}

export function previewCorrectionBatch(dir, changes, { assertUnlocked = () => {} } = {}) {
  assertBatchSupported(dir);
  return preview(dir, plan(dir, changes, assertUnlocked));
}

export function applyCorrectionBatch(dir, changes, suppliedPreview, {
  assertUnlocked = () => {}, write = store.writeAtomic,
} = {}) {
  if (typeof suppliedPreview !== 'string' || !digest.test(suppliedPreview)) throw new Error('Expected preview SHA-256');
  const check = () => {
    assertBatchSupported(dir);
    const rows = plan(dir, changes, assertUnlocked);
    if (preview(dir, rows).preview_sha !== suppliedPreview) throw new Error('Proposal differs from preview');
    return rows;
  };
  return executeTransaction(dir, check, suppliedPreview, { assertUnlocked, write });
}

function executeTransaction(dir, check, suppliedPreview, { assertUnlocked, write },
  metadata = {}, result = (rows) => preview(dir, rows)) {
  check(); // Invalid plans never create a lock, snapshot or journal.
  return store.withProjectLock(dir, () => {
    const guard = lockGuard(dir);
    const rows = check(); // Repeat against the live binder and live file bytes under the lock.
    const batchId = randomUUID();
    const folder = journal(dir, batchId);
    guard();
    fs.mkdirSync(safePath(dir, 'snapshots', rootName), { recursive: true });
    fs.mkdirSync(folder);
    const manifest = { version: 1, batch_id: batchId, at: new Date().toISOString(),
      preview_sha: suppliedPreview, status: 'preparing', ...metadata,
      documents: rows.map(({ id, expected_sha, next_sha }) => ({ id, expected_sha, next_sha })) };
    try {
      writeManifest(folder, manifest);
      for (const row of rows) {
        guard();
        const backup = safePath(folder, row.id + '.before.html');
        store.writeAtomic(backup, row.before);
        verifiedRead(backup, row.expected_sha);
      }
      manifest.status = 'prepared';
      writeManifest(folder, manifest);
    } catch (e) {
      return { status: 'preparation_failed', batch_id: batchId, error: failText(e) };
    }
    try {
      for (const row of rows) {
        guard();
        assertUnlocked(dir, row.id);
        const live = documentPath(dir, allowedDocs(dir), row.id);
        verifiedRead(live, row.expected_sha);
        write(live, row.next);
        verifiedRead(live, row.next_sha);
      }
      const allowed = allowedDocs(dir);
      for (const row of rows) verifiedRead(documentPath(dir, allowed, row.id), row.next_sha);
      guard();
      writeManifest(folder, { ...manifest, status: 'committed' });
      return { status: 'committed', batch_id: batchId, ...metadata, ...result(rows) };
    } catch (e) {
      return { ...restore(dir, batchId, folder, manifest, { assertUnlocked, write, guard }), error: failText(e) };
    }
  });
}

function readManifest(dir, batchId, statuses) {
  const folder = journal(dir, batchId);
  const file = safePath(folder, 'manifest.json');
  if (!fs.lstatSync(file).isFile() || fs.statSync(file).size > 384000) throw new Error('Invalid batch manifest');
  const raw = fs.readFileSync(file);
  const m = JSON.parse(raw);
  if (m.version !== 1 || m.batch_id !== batchId || !statuses.includes(m.status) ||
      !Array.isArray(m.documents) || !m.documents.length || m.documents.length > maxDocs ||
      !m.documents.every((x) => typeof x.id === 'string' && idPattern.test(x.id) &&
        typeof x.expected_sha === 'string' && digest.test(x.expected_sha) &&
        typeof x.next_sha === 'string' && digest.test(x.next_sha) && x.expected_sha !== x.next_sha) ||
      new Set(m.documents.map((x) => x.id.toLowerCase())).size !== m.documents.length)
    throw new Error('Batch is not recoverable in the requested operation or manifest is invalid');
  return { folder, manifest: m, manifest_sha: sha(raw) };
}

function undoPlan(dir, batchId, assertUnlocked) {
  assertBatchSupported(dir);
  const { folder, manifest, manifest_sha } = readManifest(dir, batchId, ['committed']);
  const allowed = allowedDocs(dir);
  const rows = manifest.documents.map(({ id, expected_sha, next_sha }) => {
    const file = documentPath(dir, allowed, id);
    assertUnlocked(dir, id);
    const before = verifiedRead(file, next_sha);
    const oldFile = safePath(folder, id + '.before.html');
    const oldStat = fs.lstatSync(oldFile);
    if (!oldStat.isFile() || oldStat.size > maxBytes) throw new Error('Invalid original backup: ' + id);
    const next = verifiedRead(oldFile, expected_sha);
    return { id, before, next, expected_sha: next_sha, next_sha: expected_sha };
  });
  const documents = rows.map(({ id, expected_sha, next_sha }) => ({ id, expected_sha, next_sha }));
  const proof = { batch_id: batchId, manifest_sha, documents };
  const undo_preview_sha = sha(JSON.stringify([fs.realpathSync(dir), 'undo', proof]));
  return { rows, proof: { ...proof, undo_preview_sha } };
}

export function previewUndoCorrectionBatch(dir, batchId, { assertUnlocked = () => {} } = {}) {
  return undoPlan(dir, batchId, assertUnlocked).proof;
}

export function undoCorrectionBatch(dir, batchId, suppliedPreview, {
  assertUnlocked = () => {}, write = store.writeAtomic,
} = {}) {
  if (typeof suppliedPreview !== 'string' || !digest.test(suppliedPreview)) throw new Error('Expected undo preview SHA-256');
  let accepted;
  const check = () => {
    const { rows, proof } = undoPlan(dir, batchId, assertUnlocked);
    if (proof.undo_preview_sha !== suppliedPreview) throw new Error('Undo differs from preview');
    accepted = proof;
    return rows;
  };
  return executeTransaction(dir, check, suppliedPreview, { assertUnlocked, write },
    { undo_of: batchId }, () => ({ reverted_batch_id: batchId, documents: accepted.documents }));
}

export function recoverCorrectionBatch(dir, batchId, { assertUnlocked = () => {}, write = store.writeAtomic } = {}) {
  assertBatchSupported(dir, false);
  const validate = () => readManifest(dir, batchId, ['prepared', 'recovery_required']);
  validate();
  return store.withProjectLock(dir, () => {
    const guard = lockGuard(dir);
    const { folder, manifest } = validate();
    return restore(dir, batchId, folder, manifest, { assertUnlocked, write, guard });
  });
}

export function registerCorrectionBatchTools({ tool: register, z, assertUnlocked, anonymized }) {
  const project = z.string().refine(value => path.isAbsolute(value), "Use the absolute project path configured in MCP.");
  const tool = (name, description, shape, handler, options = {}) => register(name, description, shape, (dir, input) => {
    if (anonymized()) throw new Error("Exact correction batches are unavailable in anonymized sessions.");
    return handler(dir, input);
  }, { ...options, strictScope: true, handlerAudit: true });
  const edits = z.array(z.object({ old: z.string().min(1).max(20000), new: z.string().max(20000) })).min(1).max(maxEdits);
  const documents = z.array(z.object({ id: z.string().max(100), expected_sha: z.string().regex(digest), edits })).min(1).max(maxDocs);
  const report = (result) => {
    if (result.status !== 'committed' && result.status !== 'rolled_back')
      throw new Error(JSON.stringify(result));
    // An apply that failed and rolled back is an error, not a successful apply.
    if (result.error) throw new Error(JSON.stringify(result));
    return result;
  };
  tool('correction_batch_revisions',
    'Return the raw HTML SHA-256 for exact text document IDs under Manuscript; does not modify the project.',
    { project, ids: z.array(z.string().max(100)).min(1).max(maxDocs) },
    (dir, { ids }) => {
      assertBatchSupported(dir);
      const allowed = allowedDocs(dir);
      return ids.map((id) => ({ id, expected_sha: sha(fs.readFileSync(documentPath(dir, allowed, id))) }));
    });
  tool('preview_correction_batch',
    'Read-only batch preview: literal unique plain-text anchors in Manuscript paragraphs. Use raw HTML SHA-256 from the document; preview SHA binds the accepted proposal.',
    { project, documents }, (dir, i) => previewCorrectionBatch(dir, i.documents, { assertUnlocked }));
  tool('apply_correction_batch',
    'Apply an approved exact preview; all targets rechecked. Durable recovery journal, not OS-level atomicity. Use without concurrent editor saves.',
    { project, documents, preview_sha: z.string().regex(digest) },
    (dir, i) => report(applyCorrectionBatch(dir, i.documents, i.preview_sha, { assertUnlocked })), { writes: true });
  tool('preview_undo_correction_batch',
    'Read-only: ensure every target still has the committed batch hash and that its original backup verifies.',
    { project, batch_id: z.string().regex(batchPattern) },
    (dir, i) => previewUndoCorrectionBatch(dir, i.batch_id, { assertUnlocked }));
  tool('undo_correction_batch',
    'Revert a committed batch only after its approved undo preview. Do not edit targets concurrently.',
    { project, batch_id: z.string().regex(batchPattern), undo_preview_sha: z.string().regex(digest) },
    (dir, i) => report(undoCorrectionBatch(dir, i.batch_id, i.undo_preview_sha, { assertUnlocked })), { writes: true });
  tool('restore_incomplete_correction_batch',
    'Recover an interrupted, uncommitted batch by ID; never overwrite a document with an unexpected current SHA-256.',
    { project, batch_id: z.string().regex(batchPattern) },
    (dir, i) => report(recoverCorrectionBatch(dir, i.batch_id, { assertUnlocked })), { writes: true });
}
