import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { markdownToHtml } = require('../lib/docxImport.cjs');

// Every closing tag must match the most recently opened one.
function wellNested(html) {
  const stack = [];
  for (const m of html.matchAll(/<(\/?)([a-z0-9]+)[^>]*>/gi)) {
    if (!m[1]) stack.push(m[2]);
    else if (stack.pop() !== m[2]) return false;
  }
  return stack.length === 0;
}

describe('markdown import: bold-italic', () => {
  it('the nesting checker rejects crossed tags (negative control)', () => {
    expect(wellNested('<p><strong><em>x</strong></em></p>')).toBe(false);
    expect(wellNested('<p><strong><em>x</em></strong></p>')).toBe(true);
  });

  it('***x*** becomes properly nested strong+em', () => {
    const html = markdownToHtml("Before ***inner flow*** 'Term' after.");
    expect(html).toContain("<strong><em>inner flow</em></strong> 'Term'");
    expect(wellNested(html)).toBe(true);
  });

  it('several marks on one line stay well nested and distinct', () => {
    const html = markdownToHtml('***a*** then **b** then *c* then ***d***.');
    expect(html).toContain('<strong><em>a</em></strong> then <strong>b</strong> then <em>c</em> then <strong><em>d</em></strong>.');
    expect(wellNested(html)).toBe(true);
  });

  it('plain bold and plain italic are unchanged', () => {
    expect(markdownToHtml('Primul **bold**.')).toContain('<strong>bold</strong>');
    expect(markdownToHtml('Al doilea *it*.')).toContain('<em>it</em>');
  });
});
