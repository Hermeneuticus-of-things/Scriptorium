// Binder title is canonical. A plain leading H1 can be an echo left by old
// imports, but a different, annotated or non-leading H1 is manuscript text.
const plainHeading = /^(\s*)(<h1(?:\s+(?:(?:class|style)\s*=\s*(?:"[^"]*"|'[^']*')\s*)*)?>)([\s\S]*?)<\/h1\s*>/iu;
const marks = /<\/?(?:strong|em|b|i|u|s|sub|sup|span)\s*>/giu;
const entityMap = Object.freeze({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' });
const decode = s => s.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/giu, (original, entity) => {
  if (entity[0] !== '#') return entityMap[entity.toLowerCase()];
  const hex = entity[1].toLowerCase() === 'x';
  const n = parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
  return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : original;
});
const norm = value => String(value ?? '').normalize('NFC').replace(/\s+/gu, ' ').trim();

function leadingTitle(html) {
  const match = plainHeading.exec(html);
  if (!match) return null;
  const text = match[3].replace(marks, '');
  // Reject other embedded elements, attributes, comments and inline annotations.
  if (/[<>]/u.test(text)) return null;
  return { prefix: match[1], end: match[0].length, heading: match[0].slice(match[1].length), value: norm(decode(text)) };
}

export function projectDocumentBody(node, value) {
  const html = String(value ?? '');
  const match = node && !node.root && node.type !== 'media' && leadingTitle(html);
  if (!match || !match.value || (match.value !== norm(node.title) && match.value !== node.canonicalBodyHeading)) {
    return { html, recognized: false, heading: '' };
  }
  return { html: match.prefix + html.slice(match.end), recognized: true, heading: match.heading };
}

// Derive provenance before replacing the one canonical value. An old body is
// kept byte-for-byte; the stored normalized echo can still be suppressed after
// multiple renames. No project-wide migration or snapshot rewrites.
export function titleRenamePatch(node, newTitle, html) {
  const title = String(newTitle ?? '').trim();
  if (title === node.title) return { title };
  const existing = leadingTitle(String(html ?? ''));
  if (!node.root && node.type !== 'media' && existing?.value && existing.value === norm(node.title)) {
    return { title, canonicalBodyHeading: existing.value };
  }
  return { title };
}

export function documentBodyForOutput(node, html, outputHasTitle) {
  const body = projectDocumentBody(node, html);
  if (!body.recognized || outputHasTitle) return body.html;
  const title = String(node.title ?? '').replace(/[&<>"']/gu, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
  return title ? '<h1>' + title + '</h1>' + body.html : body.html;
}
