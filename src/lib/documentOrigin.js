// Derived UI provenance: never writes labels, status, compile flags or project data.
// Archive is a specifically named folder inside Research; the stable root controls
// all other descendants. A manuscript chapter called "Arhivă" is still manuscript.
const normal = (v) => String(v || '').normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
const archiveFolder = (n) => Boolean(n.children || n.type === 'folder') && /^(arhiva|archive|archives)(?:$|[\s·:–—-])/u.test(normal(n.title));
export function documentOrigins(tree) {
  const out = new Map();
  function visit(node, inherited) {
    const root = node.root || (inherited == null ? node.id : null);
    let kind = root === 'draft' ? 'draft' : root === 'research' ? 'research' : root === 'trash' ? 'trash' : root === 'archive' ? 'archive' : inherited;
    if (kind === 'research' && archiveFolder(node)) kind = 'archive';
    out.set(node.id, kind || null);
    for (const child of node.children || []) visit(child, kind);
  }
  for (const node of tree || []) visit(node, null);
  return out;
}
export const isOutsideManuscript = (origin) => ['research', 'archive', 'trash'].includes(origin);

// Part introductions remain active manuscript. A separate presentation mark
// requires BOTH the matching Part and the orientation branch, never Roman
// numbering alone (which could also occur in a chapter title or source).
export function documentDisplayKinds(tree) {
  const out = documentOrigins(tree);
  const draft = (tree || []).find(n => n.root === 'draft' || n.id === 'draft');
  for (const part of draft?.children || []) {
    const m = normal(part.title).match(/^partea\s+([ivxlcdm]+)(?=$|[\s·:–—-])/u);
    if (!m || !part.children) continue;
    const roman = m[1];
    for (const branch of part.children) {
      if (!branch.children || !new RegExp('^intrarea in partea\\s+' + roman + '(?=$|[\\s·:–—-])','u').test(normal(branch.title))) continue;
      out.set(branch.id, 'orientation');
      const notation = new RegExp('^' + roman + '\\.\\s*[0-9]+\\.(?:\\s|$)', 'u');
      for (const leaf of branch.children) if (notation.test(normal(leaf.title))) out.set(leaf.id, 'orientation');
    }
  }
  return out;
}
export const hasDocumentMarker = origin => origin === 'orientation' || isOutsideManuscript(origin);
