'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { parseFragment } = require('parse5');
const { z } = require('zod');
const store = require('./store.cjs');
const sha = text => createHash('sha256').update(text).digest('hex');
const id = z.string().regex(/^[A-Za-z0-9_-]{1,120}$/);
const line = z.string().trim().min(1).max(500);
const anchor = z.object({ doc: id, paragraph: z.number().int().positive().optional(),
  digest: z.string().regex(/^[a-f0-9]{64}$/).optional() }).strict();
const mutation = z.object({
  op: z.string().uuid(), id: z.string().uuid(), expected: z.number().int().nonnegative(),
  author: line, text: z.string().trim().min(1).max(8000),
  signal: z.enum(['OPEN','REVISE','RESOLVED']),
  scope: z.enum(['project','document','paragraph','idea']),
  refs: z.array(anchor).max(2), reference: line.optional(),
}).strict();

function paragraphs(html) {
  const result = [];
  function text(n) { return n.value ?? (n.childNodes || []).map(text).join(''); }
  function visit(n) {
    if (n.tagName === 'p') result.push(sha(text(n).normalize('NFC')));
    else (n.childNodes || []).forEach(visit);
  }
  visit(parseFragment(html));
  return result;
}

// Called synchronously only by the owning main process. Both IPC and Live share this path.
function exchange(dir, input, origin = 'Inspector') {
  const file = path.join(dir, 'editorial-feedback.v1.json');
  const stat = fs.lstatSync(file, { throwIfNoEntry:false });
  if (stat && (!stat.isFile() || stat.nlink !== 1)) throw Error('INVALID_FEEDBACK_FILE');
  const data = stat ? JSON.parse(fs.readFileSync(file,'utf8')) : { schema:1, events:[] };
  if (data.schema !== 1 || !Array.isArray(data.events)) throw Error('UNKNOWN_FEEDBACK_SCHEMA');
  const latest = new Map(data.events.map(e => [e.id,e]));
  if (!input && !latest.size) return [];
  const draft = store.loadProject(dir,{readOnly:true}).tree.find(n => n.root === 'draft');
  const docs = new Set(), cache = new Map();
  function visit(n) {
    if (n.type === 'text') docs.add(n.id);
    (n.children || []).forEach(visit);
  }
  if (draft) visit(draft);
  function hashes(doc) {
    if (!cache.has(doc)) cache.set(doc,paragraphs(store.readDoc(dir,doc)));
    return cache.get(doc);
  }
  function resolve(ref) {
    id.parse(ref.doc);
    if (!docs.has(ref.doc)) return { ...ref, stale:true };
    if (!ref.paragraph) return ref;
    const list = hashes(ref.doc);
    const digest = ref.digest || list[ref.paragraph-1];
    const at = list.indexOf(digest);
    if (at < 0 || at !== list.lastIndexOf(digest)) return { ...ref, stale:true };
    return { ...ref, digest, paragraph:at+1 };
  }
  function view(row) {
    const refs = row.refs.map(resolve);
    return { ...row, refs, state:refs.some(r=>r.stale) ? 'STALE' : row.signal };
  }
  if (!input) {
    const history = new Map();
    for (const e of data.events) {
      if (latest.get(e.id) === e) continue;
      if (!history.has(e.id)) history.set(e.id,[]);
      history.get(e.id).push({version:e.version,author:e.author,origin:e.origin,text:e.text,at:e.at,signal:e.signal});
    }
    return [...latest.values()].map(e=>({...view(e), history:history.get(e.id)||[]}));
  }
  const m = mutation.parse(input);
  const request = sha(JSON.stringify([origin,m]));
  const duplicate = data.events.find(e=>e.op===m.op);
  if (duplicate) {
    if (duplicate.request !== request) throw Error('OP_REUSED');
    return view(duplicate);
  }
  const prev = latest.get(m.id);
  if ((prev?.version || 0) !== m.expected) throw Error('VERSION_CONFLICT');
  if (prev && prev.scope !== m.scope) throw Error('SCOPE_CONFLICT');
  const count = {project:0, document:1, paragraph:1, idea:2}[m.scope];
  if (m.refs.length !== count || (count===2 && (!m.reference || m.refs[0].doc===m.refs[1].doc)) ||
      m.refs.some(r => Boolean(r.paragraph) !== ['idea','paragraph'].includes(m.scope) ||
        (!r.paragraph && r.digest))) throw Error('INVALID_SCOPE');
  const refs = m.refs.map(resolve);
  if (refs.some(r=>r.stale)) throw Error('STALE_OR_AMBIGUOUS');
  if (prev && refs.some((r,i)=>r.doc!==prev.refs[i].doc || r.digest!==prev.refs[i].digest))
    throw Error('ANCHOR_CONFLICT');
  const row = {...m, refs:refs.map((r,i)=>({...r,anchorId:prev?.refs[i].anchorId || randomUUID()})),
    request, origin, version:m.expected+1, at:new Date().toISOString()};
  data.events.push(row);
  store.writeAtomic(file, JSON.stringify(data));
  return view(row);
}
module.exports = {exchange, mutation, paragraphs};
