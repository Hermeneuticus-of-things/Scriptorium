// Exact single-passage planning for already scoped native manuscript files.
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';

const MAX_BYTES = 16 * 1024 * 1024;
const hash = data => createHash('sha256').update(data).digest('hex');
const rawTextTags = new Set(['script', 'style', 'title', 'textarea', 'noscript', 'template', 'svg', 'math', 'iframe', 'xmp', 'plaintext']);
const token = /<!--[^]*?-->|<![A-Za-z][^>]*>|<\/?[A-Za-z][A-Za-z0-9:-]*(?=[\s/>])(?:[^<>"']|"[^"]*"|'[^']*')*>/y;

function safeEntry(file, kind, optional = false) {
  let st;
  try { st = fs.lstatSync(file); }
  catch (e) { if (optional && e.code === 'ENOENT') return null; throw e; }
  if (st.isSymbolicLink() || (kind === 'dir' ? !st.isDirectory() : !st.isFile() || st.nlink !== 1)) {
    throw new Error('Unsupported file or link in the native project.');
  }
  return st;
}

function readRaw(file) {
  const stat = safeEntry(file, 'file');
  if (stat.size > MAX_BYTES) throw new Error('Document too large for exact passage review.');
  const bytes = fs.readFileSync(file);
  const html = bytes.toString('utf8');
  if (bytes.length > MAX_BYTES || !Buffer.from(html, 'utf8').equals(bytes)) {
    throw new Error('Exact passage review requires valid UTF-8 bytes within the size limit.');
  }
  return { bytes, html, sha: hash(bytes) };
}

function checkLiteral(value) {
  // Forbid invisible controls and broken Unicode, and keep the operation single-node.
  if (!value.trim() || /[\u0000-\u001f\u007f\r\n]/u.test(value) || Buffer.from(value, 'utf8').toString('utf8') !== value) {
    throw new Error('Passage must be nonempty plain text on one line.');
  }
}
function escaped(value) {
  return value.replace(/[&<>]/gu, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'})[c]);
}

function assertTextNode(html, start, end) {
  // Conservative lexical check, not an HTML parser or repair tool. Native HTML
  // is scanned from the start so attributes, comments and raw-text areas never
  // count as writable text. Missing/unsupported markup fails closed.
  let at = 0;
  let blocked = null;
  while (at <= start) {
    const next = html.indexOf('<', at);
    const stop = next < 0 ? html.length : next;
    if (start >= at && start < stop && end <= stop && !blocked) {
      for (const match of html.slice(at, stop).matchAll(/&(?:#[xX][0-9a-fA-F]+|#\d+|[A-Za-z][A-Za-z0-9]*);?/gu)) {
        const pos = at + match.index;
        if (pos < end && pos + match[0].length > start) throw new Error('Anchor overlaps an HTML character reference.');
      }
      return;
    }
    if (next < 0 || next > start) break;
    token.lastIndex = next;
    const tagged = token.exec(html);
    if (!tagged || start < token.lastIndex && start >= next) break;
    const name = tagged[0].match(/^<(\/?)([A-Za-z][A-Za-z0-9:-]*)/u);
    if (name) {
      const lower = name[2].toLowerCase();
      if (blocked === lower && name[1]) blocked = null;
      else if (!blocked && !name[1] && rawTextTags.has(lower)) blocked = lower;
    }
    at = token.lastIndex;
  }
  throw new Error('Anchor must be wholly within a single native HTML text node.');
}

function calculate(raw, { old_fragment: old, new_fragment: replacement, expected_sha256: expected }) {
  if (raw.sha !== expected) throw new Error('Document revision has changed; obtain a new preview.');
  checkLiteral(old);
  checkLiteral(replacement);
  if (/[<>&]/u.test(old)) throw new Error('Anchor cannot contain HTML markup or character references.');
  const at = raw.html.indexOf(old);
  // Search from the next code unit, including potentially overlapping matches.
  if (at < 0 || raw.html.indexOf(old, at + 1) >= 0) throw new Error('Anchor must occur exactly once.');
  assertTextNode(raw.html, at, at + old.length);
  const html = raw.html.slice(0, at) + escaped(replacement) + raw.html.slice(at + old.length);
  if (html === raw.html) throw new Error('The preview would make no change.');
  const bytes = Buffer.byteLength(html);
  if (bytes > MAX_BYTES) throw new Error('The replacement exceeds the native document size limit.');
  return { html, bytes, sha: hash(html) };
}

export function registerExactPassageTools({ tool, z, store, scoped, anonymized, assertUnlocked }) {
  const project = z.string().min(1).refine(v => path.isAbsolute(v)).describe('Absolute path of the explicitly scoped project');
  const id = z.string().regex(/^[A-Za-z0-9-]{1,100}$/u).refine(v => !/^-+$|^(con|prn|aux|nul|com\d|lpt\d)$/iu.test(v));
  const sha = z.string().regex(/^[a-f0-9]{64}$/u);
  const fields = { project, id, expected_sha256: sha, old_fragment: z.string().min(1).max(8192), new_fragment: z.string().min(1).max(8192) };

  function location(dir, id, forWrite = false) {
    if (!scoped(dir)) throw new Error('An explicit --project or SCRIBNER_PROJECTS scope is required.');
    // Anonymized sessions never receive or round-trip literal text/hash plans.
    if (anonymized()) throw new Error('Exact raw passage tools are disabled in anonymized sessions.');
    const root = fs.realpathSync.native(dir);
    safeEntry(path.join(root, 'project.json'), 'file');
    safeEntry(path.join(root, 'docs'), 'dir');
    const before = store.loadProject(root, { readOnly: true });
    const draft = before.tree.find(row => row.root === 'draft');
    const node = draft && store.findNode(draft.children, id);
    if (!node || node.type !== 'text') throw new Error('Only an existing manuscript text document is eligible.');
    if (forWrite) {
      if (node.locked) throw new Error('The manuscript document is locked.');
      assertUnlocked(root, id);
    }
    return { root, file: path.join(root, 'docs', id + '.html'), node };
  }

  tool('passage_document_revision', 'Read only the raw UTF-8 SHA-256 and size for this scoped manuscript document; no prose, notes or annotations returned.',
    { project, id }, (dir, { id }) => {
      const raw = readRaw(location(dir, id).file);
      return { id, sha256: raw.sha, bytes: raw.bytes.length };
    }, { strictScope: true });

  tool('preview_exact_passage', 'Plan a literal single-node plain-text change against an expected raw document SHA-256. No disk writes or text echoed.',
    fields, (dir, input) => {
      const raw = readRaw(location(dir, input.id).file);
      const next = calculate(raw, input);
      return { id: input.id, before_sha256: raw.sha, proposed_sha256: next.sha, before_bytes: raw.bytes.length, proposed_bytes: next.bytes, matches: 1, applied: false };
    }, { strictScope: true });

  tool('apply_exact_passage', 'Apply the same reviewed literal passage plan only if both SHA-256 revisions and the unique text anchor still match. Saves a reversible native snapshot and metadata-only audit.',
    { ...fields, proposed_sha256: sha }, (dir, input) => {
      const initial = location(dir, input.id, true);
      // Make precondition failures side-effect-free, including no transient lock.
      const check = ({ file }) => {
        const raw = readRaw(file);
        const next = calculate(raw, input);
        if (next.sha !== input.proposed_sha256) throw new Error('Replacement differs from the preview.');
        return { raw, next };
      };
      check(initial);
      return store.withProjectLock(initial.root, () => {
        const { root, file } = location(dir, input.id, true);
        if (root !== initial.root || file !== initial.file) throw new Error('Project scope changed.');
        const { raw, next } = check({ file });
        const snapshots = path.join(root, 'snapshots');
        safeEntry(snapshots, 'dir', true);
        safeEntry(path.join(snapshots, input.id), 'dir', true);
        const audit = path.join(root, 'agent-log.jsonl');
        safeEntry(audit, 'file', true);
        const operation = randomUUID();
        const snapshot = store.takeSnapshot(root, input.id, 'Before exact MCP passage edit');
        const snapFile = path.join(snapshots, input.id, snapshot.file);
        const snap = JSON.parse(fs.readFileSync(snapFile, 'utf8'));
        if (hash(snap.html) !== raw.sha || !readRaw(file).bytes.equals(raw.bytes)) {
          // A non-cooperating external writer won this race. Never overwrite it.
          throw new Error('Document changed during snapshot creation; retry with a fresh preview.');
        }
        const auditRow = phase => ({
          date: new Date().toISOString(), tool: 'apply_exact_passage', operation, phase,
          id: input.id, before_sha256: raw.sha, proposed_sha256: next.sha, snapshot: snapshot.file,
        });
        fs.appendFileSync(audit, JSON.stringify(auditRow('prepared')) + '\n');
        if (!readRaw(file).bytes.equals(raw.bytes)) throw new Error('Document changed after preparation; retry with a fresh preview.');
        store.writeAtomic(file, next.html);
        const verify = readRaw(file);
        if (verify.sha !== next.sha) throw new Error('Write could not be verified; check native snapshot and prepared audit record.');
        let audit_status = 'applied';
        try { fs.appendFileSync(audit, JSON.stringify(auditRow('applied')) + '\n'); }
        catch { audit_status = 'prepared_only'; }
        return { id: input.id, applied: true, operation, before_sha256: raw.sha, after_sha256: verify.sha, snapshot, audit_status };
      });
    }, { writes: true, handlerAudit: true, strictScope: true });
}
