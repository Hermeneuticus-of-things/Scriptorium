const QUOTE_MAX = 4000;
const CONTEXT_MAX = 500;
const NOTE_MAX = 4000;
const IMPORT_MAX = 512 * 1024;
const IMPORT_LINES_MAX = 500;
const decisions = new Set(['open', 'corrected', 'kept']);

function textField(value, label, max, required = false) {
  if (value == null && !required) return '';
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) {
    throw new Error('Câmp invalid: ' + label);
  }
  return value;
}

function documentId(value) {
  const id = textField(value, 'document', 100, true);
  if (!/^[A-Za-z0-9][A-Za-z0-9-]*$/.test(id)) throw new Error('ID de document invalid.');
  return id;
}

function anchors(text, quote, prefix, suffix) {
  const positions = [];
  let count = 0;
  let at = text.indexOf(quote);
  while (at !== -1) {
    count++;
    const end = at + quote.length;
    if ((!prefix || (at >= prefix.length && text.slice(at - prefix.length, at) === prefix)) &&
        (!suffix || text.slice(end, end + suffix.length) === suffix)) {
      if (positions.length < 2) positions.push({ start: at, end });
    }
    at = text.indexOf(quote, at + 1);
  }
  return { count, positions };
}

export function resolvePassage(entry, document) {
  if (!document || document.id !== entry.docId || typeof document.text !== 'string') return { state: 'unavailable' };
  const { quote, prefix = '', suffix = '' } = entry;
  if (typeof quote !== 'string' || !quote.trim() || quote.length > QUOTE_MAX) return { state: 'missing' };
  const { count, positions } = anchors(document.text, quote, prefix, suffix);
  if (!count) return { state: 'missing' };
  if (positions.length === 1) return { state: 'anchored', ...positions[0] };
  if (count === 1 && !entry.contextRequired) {
    // A once-unique quote may survive a change just outside it.
    const start = document.text.indexOf(quote);
    return { state: 'anchored', start, end: start + quote.length };
  }
  return { state: positions.length ? 'ambiguous' : 'context_changed' };
}

export function createObservation(input, document, metadata = {}) {
  const entry = {
    id: metadata.id ?? globalThis.crypto.randomUUID(),
    docId: documentId(input.docId),
    quote: textField(input.quote, 'pasaj', QUOTE_MAX, true),
    prefix: textField(input.prefix, 'text anterior', CONTEXT_MAX),
    suffix: textField(input.suffix, 'text ulterior', CONTEXT_MAX),
    note: textField(input.note, 'observație', NOTE_MAX, true),
    evidence: textField(input.evidence, 'dovadă cerută', NOTE_MAX),
    version: textField(document?.version ?? input.version, 'versiune', 160),
    createdAt: metadata.at ?? new Date().toISOString(),
    decision: 'open',
  };
  if (document?.id !== entry.docId || typeof document.text !== 'string') throw new Error('Încarcă textul documentului.');
  if (input.version && document.version && input.version !== document.version) throw new Error('Selecția provine din altă versiune. Alege pasajul din nou.');
  entry.contextRequired = anchors(document.text, entry.quote, entry.prefix, entry.suffix).count > 1;
  if (resolvePassage(entry, document).state !== 'anchored') throw new Error('Pasajul trebuie identificat exact și univoc în document.');
  return entry;
}

export function reviewObservation(entry, decision, document, metadata = {}) {
  if (!decisions.has(decision)) throw new Error('Decizie invalidă.');
  if (decision !== 'open' && resolvePassage(entry, document).state !== 'anchored') {
    throw new Error('Reverifică întâi ancora în textul curent.');
  }
  return {
    ...entry,
    decision,
    reviewedAt: decision === 'open' ? '' : metadata.at ?? new Date().toISOString(),
    reviewedVersion: decision === 'open' ? '' : textField(document.version, 'versiune', 160),
  };
}

// A JSONL line is untrusted data. Only literal strings and known, loaded IDs
// are consumed. Imported claims of completion, commands and arbitrary metadata
// have no effect. Any invalid line rejects the entire import.
export function parseAuditJsonl(raw, documents, metadata = {}) {
  if (typeof raw !== 'string' || new TextEncoder().encode(raw).length > IMPORT_MAX) throw new Error('Fișier JSONL prea mare (maxim 512 KiB).');
  const docs = new Map((documents ?? []).map(doc => [doc.id, doc]));
  const lines = raw.replace(/^\uFEFF/u, '').split(/\r?\n/u);
  if (lines.length > IMPORT_LINES_MAX + 1) throw new Error('Maxim 500 de linii.');
  const result = [];
  for (const [i, line] of lines.entries()) {
    if (!line.trim()) continue;
    try {
      const row = JSON.parse(line);
      if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('Se așteaptă un obiect.');
      const version = textField(row.version, 'versiune', 160);
      const karma = !Object.hasOwn(row, 'docId') && Object.hasOwn(row, 'doc');
      let input;
      if (karma) {
        const statuses = [row.state, row.status, row.verdict, row.decision].filter(x => x !== undefined);
        const open = statuses.length > 0 && statuses.every(x => x === 'OPEN');
        const native = row.status === 'DE_REVIZUIT' && statuses.every(x => x === 'DE_REVIZUIT') &&
          typeof row.anchorSha === 'string' && /^[0-9a-f]{64}$/u.test(row.anchorSha) &&
          row.id === 'CTX-' + row.anchorSha.slice(0, 20);
        if ((!open && !native) || !/^[0-9a-f]{64}$/u.test(version)) {
          throw new Error('Profilul Karma acceptă OPEN sau DE_REVIZUIT cu identitatea CTX a ancorei și un SHA-256 exact.');
        }
        if (!Array.isArray(row.questions) || !row.questions.length || row.questions.length > 40) throw new Error('Lista de întrebări lipsește sau depășește 40.');
        input = { docId: row.doc, quote: row.sentence, note: 'Observație importată din coada Karma.', evidence: row.questions.map(q => textField(q, 'întrebare', NOTE_MAX, true)).join('\n'), version };
      } else {
        input = { docId: row.docId, quote: row.quote, prefix: row.prefix, suffix: row.suffix, note: row.note, evidence: row.evidence, version };
      }
      const doc = docs.get(input.docId);
      if (version && !doc?.version) throw new Error('Versiunea curentă a documentului nu este disponibilă.');
      if (version && version !== doc.version) throw new Error('Versiunea din fișier diferă de versiunea curentă.');
      result.push(createObservation(input, doc, { at: metadata.at, id: metadata.idFor?.(i + 1) }));
    } catch (error) {
      throw new Error('Linia ' + (i + 1) + ': ' + (error?.message || 'intrare invalidă'));
    }
  }
  return result;
}

export function reanchorObservation(entry, selection, document, metadata = {}) {
  const anchored = createObservation({ ...selection, docId: entry.docId, note: entry.note, evidence: entry.evidence }, document, { at: entry.createdAt, id: entry.id });
  if (anchored.quote === entry.quote && anchored.prefix === entry.prefix && anchored.suffix === entry.suffix &&
      anchored.contextRequired === entry.contextRequired) return entry;
  return {
    ...anchored,
    previousAnchor: {
      quote: entry.quote, prefix: entry.prefix, suffix: entry.suffix, version: entry.version,
      decision: entry.decision, reviewedAt: entry.reviewedAt || '', reviewedVersion: entry.reviewedVersion || '',
      reanchoredAt: metadata.at ?? new Date().toISOString(),
    },
  };
}
