import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { markdownToHtml } = require('../lib/docxImport.cjs');

describe('markdown import: underscores', () => {
  it('keeps "_" inside a word as typed', () => {
    expect(markdownToHtml('files a_b_c and snake_case_name stay')).toBe('<p>files a_b_c and snake_case_name stay</p>');
    expect(markdownToHtml('see http://e.x/a_b_c')).toBe('<p>see http://e.x/a_b_c</p>');
  });

  it('still reads _word_ around a word as emphasis (negative control)', () => {
    expect(markdownToHtml('a _word_ here')).toBe('<p>a <em>word</em> here</p>');
    expect(markdownToHtml('_Saṃskāra_, then')).toBe('<p><em>Saṃskāra</em>, then</p>');
    expect(markdownToHtml('(_two words_)')).toBe('<p>(<em>two words</em>)</p>');
  });
});

describe('markdown import: headings', () => {
  it('reads all six heading levels', () => {
    expect(markdownToHtml('#### Four\n##### Five\n###### Six')).toBe('<h4>Four</h4><h5>Five</h5><h6>Six</h6>');
    expect(markdownToHtml('## Two')).toBe('<h2>Two</h2>');
  });

  it('drops a closing run of "#" and keeps marks in the title', () => {
    expect(markdownToHtml('## Title ##')).toBe('<h2>Title</h2>');
    expect(markdownToHtml('## A *b* and **c**')).toBe('<h2>A <em>b</em> and <strong>c</strong></h2>');
  });

  it('does not make a heading of seven "#", of "#" without a space, or of C# (negative control)', () => {
    expect(markdownToHtml('####### Seven')).toBe('<p>####### Seven</p>');
    expect(markdownToHtml('#tag')).toBe('<p>#tag</p>');
    expect(markdownToHtml('## Written in C#')).toBe('<h2>Written in C#</h2>');
    expect(markdownToHtml('###')).toBe('<p>***</p>');
  });
});

describe('markdown import: backslash escapes', () => {
  it('makes an escaped mark literal and removes the backslash', () => {
    expect(markdownToHtml('three \\* four \\*not italic\\*')).toBe('<p>three * four *not italic*</p>');
    expect(markdownToHtml('a\\_b and \\_x\\_')).toBe('<p>a_b and _x_</p>');
    expect(markdownToHtml('\\# not a title')).toBe('<p># not a title</p>');
    expect(markdownToHtml('1990\\. A year.')).toBe('<p>1990. A year.</p>');
    expect(markdownToHtml('a \\< b \\& c')).toBe('<p>a &lt; b &amp; c</p>');
  });

  it('keeps a backslash before a letter or a digit, and unescaped marks still work (negative control)', () => {
    expect(markdownToHtml('C:\\temp\\new 5\\3')).toBe('<p>C:\\temp\\new 5\\3</p>');
    expect(markdownToHtml('\\*a\\* and *b*')).toBe('<p>*a* and <em>b</em></p>');
  });
});

describe('markdown import: ordered list numbers', () => {
  it('keeps the number an ordered list starts at', () => {
    expect(markdownToHtml('7. seven\n8. eight')).toBe('<ol start="7"><li><p>seven</p></li><li><p>eight</p></li></ol>');
    expect(markdownToHtml('1990. It was a year.')).toBe('<ol start="1990"><li><p>It was a year.</p></li></ol>');
  });

  it('writes no start for a list that begins at 1 or for a bullet list (negative control)', () => {
    expect(markdownToHtml('1. a\n2. b')).toBe('<ol><li><p>a</p></li><li><p>b</p></li></ol>');
    expect(markdownToHtml('- a')).toBe('<ul><li><p>a</p></li></ul>');
  });
});

describe('markdown import: signs that must pass through untouched', () => {
  it('leaves straight apostrophes, both kinds of quotes, dashes and IAST letters as typed', () => {
    const line = "***urma faptei*** 'Saṃskāra' «a» „b” d'ale – 1990–1995 … ṛ ṝ ṇ ṣ ś ṃ ḥ ā ī ū ṭ ḍ ñ ṅ";
    expect(markdownToHtml(line)).toBe(`<p><strong><em>urma faptei</em></strong> ${line.slice('***urma faptei*** '.length)}</p>`);
    expect(markdownToHtml('"straight" -- and --- stay')).toBe('<p>"straight" -- and --- stay</p>');
  });
});
