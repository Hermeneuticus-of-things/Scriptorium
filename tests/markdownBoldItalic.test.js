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

describe('markdown import: lists', () => {
  it('turns "- x" lines into one bullet list, across blank lines, with inline marks', () => {
    const html = markdownToHtml("Intro:\n\n- ***first*** 'A': one\n\n- second\n\nAfter.");
    expect(html).toBe("<p>Intro:</p><ul><li><p><strong><em>first</em></strong> 'A': one</p></li><li><p>second</p></li></ul><p>After.</p>");
    expect(wellNested(html)).toBe(true);
  });

  it('turns "1. x" lines into an ordered list and keeps it apart from a bullet list', () => {
    expect(markdownToHtml('1. a\n2) b\n- c')).toBe('<ol><li><p>a</p></li><li><p>b</p></li></ol><ul><li><p>c</p></li></ul>');
  });

  it('does not make a list out of a dash inside a sentence, a rule, or a number mid-line (negative control)', () => {
    expect(markdownToHtml('a - b')).toBe('<p>a - b</p>');
    expect(markdownToHtml('---')).toBe('<p>***</p>');
    expect(markdownToHtml('* * *')).toBe('<p>***</p>');
    expect(markdownToHtml('-fara spatiu')).toBe('<p>-fara spatiu</p>');
    expect(markdownToHtml('In 1990. a fost')).toBe('<p>In 1990. a fost</p>');
    expect(markdownToHtml('*italic la inceput* de rand')).toBe('<p><em>italic la inceput</em> de rand</p>');
  });
});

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
