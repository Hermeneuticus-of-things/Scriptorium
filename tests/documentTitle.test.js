import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { titleRenamePatch, projectDocumentBody, documentBodyForOutput } from '../lib/documentTitle.mjs';
const require = createRequire(import.meta.url);
const { buildDocument, compileHtml } = require('../lib/compile.cjs');

const node = { id: 'target', type: 'text', title: 'Vechi & text', includeInCompile: true };
const html = '  <h1><em>Vechi</em> &amp; text</h1><p>Proza rămâne.</p><h1>Titlu intern</h1>';
const renamed = { ...node, ...titleRenamePatch(node, 'Nou & exact', html) };

describe('canonical document title', () => {
  it('recognises a plain first echo before a rename, including encoded text and inline typography', () => {
    expect(renamed).toMatchObject({ title: 'Nou & exact', canonicalBodyHeading: 'Vechi & text' });
    expect(projectDocumentBody(renamed, html)).toEqual({ html: '  <p>Proza rămâne.</p><h1>Titlu intern</h1>', recognized: true, heading: '<h1><em>Vechi</em> &amp; text</h1>' });
    const multiple = { ...renamed, ...titleRenamePatch(renamed, 'Titlu final', html) };
    expect(projectDocumentBody(multiple, html).recognized).toBe(true);
  });

  it.each([
    '<h1>Un titlu distinct</h1><p>Text</p>',
    '<p>Text</p><h1>Vechi &amp; text</h1>',
    '<h1 id="anchor">Vechi &amp; text</h1>',
    '<h1><span data-comment="note">Vechi</span> &amp; text</h1>',
    '<blockquote><h1>Vechi &amp; text</h1></blockquote>',
  ])('does not drop intended headings or annotations: %s', body => {
    expect(titleRenamePatch(node, 'Nou', body)).toEqual({ title: 'Nou' });
    expect(projectDocumentBody(node, body)).toEqual({ html: body, recognized: false, heading: '' });
  });

  it('keeps canonical title as a single in-body heading when output does not generate another one', () => {
    expect(documentBodyForOutput(renamed, html, false)).toBe('<h1>Nou &amp; exact</h1>  <p>Proza rămâne.</p><h1>Titlu intern</h1>');
    expect(documentBodyForOutput(renamed, html, true)).not.toContain('Vechi');
    expect(documentBodyForOutput(renamed, '<p>Proză</p>', false)).toBe('<p>Proză</p>');
  });

  it('uses the same title for compile section and generated ToC and removes only the duplicate echo', () => {
    const p = { title: 'Carte', tree: [{ id: 'draft', root: 'draft', type: 'folder', children: [renamed] }] };
    const opts = { toc: true, documentTitles: true };
    const result = buildDocument(p, () => html, opts);
    expect(result.items.find(x => x.kind === 'toc').entries).toEqual([{ id: 'sec-1', title: 'Nou & exact', level: 1 }]);
    expect(result.items.find(x => x.kind === 'section')).toMatchObject({ title: 'Nou & exact' });
    const out = compileHtml(p, () => html, opts);
    expect(out).not.toContain('Vechi');
    expect(out).toContain('Titlu intern');
    expect(out).toContain('Proza rămâne.');
  });
});
