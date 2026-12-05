import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const JSZip = require('jszip');
const compile = require('../lib/compile.cjs');
const F = require('../lib/compileFormats.cjs');
const { markdownToHtml } = require('../lib/docxImport.cjs');

// The whole road of a book kept as Markdown: file -> import -> project document -> every compile
// output. Each sign of the sample must arrive as typed; only the marks around it change form.
const MD = [
  '## Heading with ṛṣi',
  '',
  "First: ***urma faptei*** 'Saṃskāra' stays, with **plain bold** and *plain italic* beside it.",
  '',
  'Old form: **Karma** (*kárma*) and nested **strong *and slanted* strong again**.',
  '',
  'Quotes «french» and „romanian”, with „a quote «inside» it”.',
  '',
  'IAST: ṛ ṝ ṇ ṣ ś ṃ ḥ ā ī ū ṭ ḍ ñ ṅ Ṛ Ṣ Ś Ā, Kṛṣṇa, Śiva, saṃsāra, duḥkha, Aṣṭāṅga.',
  '',
  'En dash – between words, range 1990–1995, ellipsis… and three dots...',
  '',
  "Straight apostrophe: d'ale, 'Ātman' first and last 'Brahman'.",
  '',
  'Romanian: ă â î ș ț Ă Â Î Ș Ț.',
  '',
  '### Third level heading',
  '',
  "- first item with ***sense*** 'Term'",
  '- second item',
  '',
  'Bare signs: a < b & c > d, 5 * 3 = 15.',
].join('\n');

// What a reader must find, line by line, in any output.
const LINES = [
  'Heading with ṛṣi',
  "First: urma faptei 'Saṃskāra' stays, with plain bold and plain italic beside it.",
  'Old form: Karma (kárma) and nested strong and slanted strong again.',
  'Quotes «french» and „romanian”, with „a quote «inside» it”.',
  'IAST: ṛ ṝ ṇ ṣ ś ṃ ḥ ā ī ū ṭ ḍ ñ ṅ Ṛ Ṣ Ś Ā, Kṛṣṇa, Śiva, saṃsāra, duḥkha, Aṣṭāṅga.',
  'En dash – between words, range 1990–1995, ellipsis… and three dots...',
  "Straight apostrophe: d'ale, 'Ātman' first and last 'Brahman'.",
  'Romanian: ă â î ș ț Ă Â Î Ș Ț.',
  'Third level heading',
  "first item with sense 'Term'",
  'second item',
  'Bare signs: a < b & c > d, 5 * 3 = 15.',
];

// The first-line indent a synced book carries on every body paragraph (not inside lists).
function indentParagraphs(html, cm = '0.7') {
  let depth = 0;
  return html.replace(/<(\/?)(li|blockquote|p)(\s[^>]*)?>/gi, (all, close, tag) => {
    if (tag.toLowerCase() !== 'p') {
      depth += close ? -1 : 1;
      return all;
    }
    return close || depth > 0 ? all : `<p style="text-indent: ${cm}cm" data-first-indent="${cm}">`;
  });
}

const HTML = indentParagraphs(markdownToHtml(MD));
const project = () => ({
  title: 'Sample',
  author: 'A',
  tree: [{ id: 'draft', root: 'draft', type: 'folder', title: 'Manuscript', children: [
    { id: 'c1', type: 'folder', title: 'Chapter', includeInCompile: true, children: [{ id: 's1', type: 'text', title: 'Doc', includeInCompile: true }] },
  ] }],
});
const read = (html) => (id) => (id === 's1' ? html : '');

const unescape = (s) => s.replace(/&apos;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#160;/g, ' ').replace(/&amp;/g, '&');
const textOfXml = (xml, blockEnd) => unescape(xml.replace(blockEnd, '\n').replace(/<[^>]+>/g, ''));
const rtfText = (rtf) => rtf.replace(/\\u(-?\d+)\?/g, (_m, n) => String.fromCharCode(Number(n) < 0 ? Number(n) + 65536 : Number(n))).replace(/\\par\b/g, '\n').replace(/\\tab\b ?/g, ' ').replace(/\{\\\*[^{}]*\}/g, '').replace(/\\[a-z]+-?\d* ?/g, '').replace(/[{}]/g, '').replace(/\\([\\{}])/g, '$1');
const mdText = (md) => md.replace(/\\([<*_#>&])/g, '$1').replace(/\*+/g, (s, i, all) => (/\d \* \d/.test(all.slice(Math.max(0, i - 2), i + 3)) ? s : '')).replace(/^#+ |^- /gm, '');

// Every closing tag must match the most recently opened one (void tags written as <x/>).
function wellFormed(xhtml) {
  const stack = [];
  for (const m of xhtml.replace(/<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>/g, '').matchAll(/<(\/?)([a-zA-Z0-9:]+)((?:[^>"']|"[^"]*"|'[^']*')*)>/g)) {
    if (/\/\s*$/.test(m[3])) continue;
    if (!m[1]) stack.push(m[2]);
    else if (stack.pop() !== m[2]) return false;
  }
  return stack.length === 0;
}

async function outputs(html, opts = {}) {
  const p = project();
  const r = read(html);
  const zipText = async (fmt, pick) => {
    const zip = await JSZip.loadAsync(await compile.compile(p, r, fmt, { ...opts }));
    const names = Object.keys(zip.files).filter(pick);
    return (await Promise.all(names.map((n) => zip.file(n).async('string')))).join('\n');
  };
  const raw = {
    html: String(await compile.compile(p, r, 'html', { ...opts })),
    pdf: String(await compile.compile(p, r, 'pdf', { ...opts })), // the HTML handed to the PDF printer
    docx: await zipText('docx', (n) => n === 'word/document.xml'),
    epub: await zipText('epub', (n) => /ch\d+\.xhtml$/.test(n)),
    odt: await zipText('odt', (n) => n === 'content.xml'),
    rtf: String(await compile.compile(p, r, 'rtf', { ...opts })),
    md: String(await compile.compile(p, r, 'md', { ...opts })),
    txt: String(await compile.compile(p, r, 'txt', { ...opts })),
  };
  const body = (h) => h.slice(h.indexOf('<body'));
  const text = {
    html: textOfXml(body(raw.html), /<\/(p|h\d|li|div)>/g),
    pdf: textOfXml(body(raw.pdf), /<\/(p|h\d|li|div)>/g),
    docx: textOfXml(raw.docx, /<\/w:p>/g),
    epub: textOfXml(raw.epub.replace(/<head>[\s\S]*?<\/head>/g, ''), /<\/(p|h\d|li|div)>/g),
    odt: textOfXml(raw.odt.slice(raw.odt.indexOf('<office:body>')), /<\/text:(p|h)>/g),
    rtf: rtfText(raw.rtf),
    md: mdText(raw.md),
    txt: raw.txt,
  };
  return { raw, text };
}

const linesOf = (t) => t.split('\n').map((l) => l.replace(/^[•\s]+/, '').trim());

// Formats that reshape the text on purpose (screenplay elements, outline only) are not books.
const BOOK_PRESETS = F.PRESETS.filter((f) => !/^(scenariu|piesa|schita|latex)/.test(f.id)).map((f) => f.id);

describe('chain fidelity: every sign reaches every output', () => {
  it('has a sample that covers the forms (the import itself is as expected)', () => {
    expect(HTML).toContain("<strong><em>urma faptei</em></strong> 'Saṃskāra'");
    expect(HTML).toContain('<strong>strong <em>and slanted</em> strong again</strong>');
    expect(HTML).toContain('<ul><li><p>first item');
    expect((HTML.match(/data-first-indent="0.7"/g) || []).length).toBe(8);
  });

  it('keeps the text line by line in HTML, PDF source, DOCX, EPUB, ODT, RTF, Markdown and plain text', async () => {
    const { text } = await outputs(HTML);
    for (const [fmt, t] of Object.entries(text)) {
      const got = linesOf(t);
      for (const line of LINES) expect(got, `${fmt}: ${line}`).toContain(line);
    }
  });

  it('keeps the text with every book preset, smart quotes and dashes included', async () => {
    expect(BOOK_PRESETS.length).toBeGreaterThan(8);
    expect(F.PRESETS.some((f) => BOOK_PRESETS.includes(f.id) && f.transforms.smartQuotes && f.transforms.dashes)).toBe(true);
    for (const formatId of BOOK_PRESETS) {
      const { text } = await outputs(HTML, { formatId });
      for (const [fmt, t] of Object.entries(text)) {
        const got = linesOf(t);
        for (const line of LINES) expect(got, `${formatId}/${fmt}: ${line}`).toContain(line);
        expect(t, `${formatId}/${fmt}: typographic apostrophe`).not.toMatch(/[‘’‚]/);
      }
    }
  });

  it('smart quotes do act on straight double quotes, so the check above can fail (negative control)', async () => {
    const { text } = await outputs('<p>He said "yes" -- then \'no\'.</p>', { formatId: 'paperback' });
    expect(text.html).toContain("He said „yes” — then 'no'.");
    const plain = await outputs('<p>He said "yes" -- then \'no\'.</p>');
    expect(plain.text.html).toContain('He said "yes" -- then \'no\'.');
  });

  it('keeps bold, italic and bold-italic on the same words in DOCX, ODT, RTF and Markdown', async () => {
    const { raw } = await outputs(HTML);
    const runs = [...raw.docx.matchAll(/<w:r>([\s\S]*?)<\/w:r>/g)].map((m) => ({
      t: unescape((/<w:t[^>]*>([\s\S]*?)<\/w:t>/.exec(m[1]) || [, ''])[1]),
      b: /<w:b\/>/.test(m[1]),
      i: /<w:i\/>/.test(m[1]),
    }));
    const run = (t) => runs.find((r) => r.t === t);
    expect(run('urma faptei')).toMatchObject({ b: true, i: true });
    expect(run('plain bold')).toMatchObject({ b: true, i: false });
    expect(run('plain italic')).toMatchObject({ b: false, i: true });
    expect(run('strong ')).toMatchObject({ b: true, i: false });
    expect(run('and slanted')).toMatchObject({ b: true, i: true });
    expect(run(" 'Saṃskāra' stays, with ")).toMatchObject({ b: false, i: false });
    expect(raw.odt).toContain('<text:span text:style-name="T_b-i">urma faptei</text:span> \'Saṃskāra\'');
    expect(raw.rtf).toContain("{\\b\\i urma faptei} 'Sa\\u7747?sk\\u257?ra'");
    expect(raw.md).toContain("***urma faptei*** 'Saṃskāra'");
    expect(raw.epub).toContain("<strong><em>urma faptei</em></strong> 'Saṃskāra'");
  });

  it('leaves notes and HTML comments of a document out of the compiled book', async () => {
    const { text } = await outputs(`<!-- working note --><p>Body.</p><p><span data-annotation="1">private</span>kept</p>`, { readNotes: () => 'NOTE TEXT' });
    for (const [fmt, t] of Object.entries(text)) {
      expect(t, fmt).not.toContain('working note');
      expect(t, fmt).not.toContain('NOTE TEXT');
      expect(t, fmt).not.toContain('private');
      expect(linesOf(t), fmt).toContain('Body.');
    }
  });
});

describe('chain fidelity: crossed inline tags', () => {
  const CROSSED = "<p>One <strong><em>urma faptei</strong></em> 'Saṃskāra' two.</p><p>A <em><strong>b</em></strong> c <strong>d <em>e</strong> f</em> g.</p>";

  it('the checker rejects crossed tags and accepts nested ones (negative control)', () => {
    expect(wellFormed(CROSSED)).toBe(false);
    expect(wellFormed('<p>a <strong><em>b</em></strong><br/></p>')).toBe(true);
  });

  it('re-nests crossed tags and returns well-nested markup unchanged', () => {
    expect(compile.balanceInline('<p>a <strong><em>x</strong></em> b</p>')).toBe('<p>a <strong><em>x</em></strong> b</p>');
    expect(compile.balanceInline('<p><strong>d <em>e</strong> f</em> g</p>')).toBe('<p><strong>d <em>e</em></strong><em> f</em> g</p>');
    expect(compile.balanceInline('<p><em>a</p><p>b</em></p>')).toBe('<p><em>a</em></p><p>b</p>');
    for (const ok of [HTML, '<p>a <span data-footnote="x > y" class="footnote"></span><img src="a.png" alt="1 > 0"> b</p>', '<ul><li><p>x</p><ul><li><p>y</p></li></ul></li></ul>', '<p>unclosed <em>mark', '<table><tr><td><p>a</p></td></tr></table>']) {
      expect(compile.balanceInline(ok)).toBe(ok);
    }
  });

  it('compiles crossed tags to a well-formed EPUB chapter with the marks on the right words', async () => {
    const { raw, text } = await outputs(CROSSED);
    expect(wellFormed(raw.epub)).toBe(true);
    expect(raw.epub).toContain("<strong><em>urma faptei</em></strong> 'Saṃskāra'");
    expect(raw.html).toContain("<strong><em>urma faptei</em></strong> 'Saṃskāra'");
    expect(raw.md).toContain("***urma faptei*** 'Saṃskāra'");
    for (const [fmt, t] of Object.entries(text)) expect(linesOf(t), fmt).toContain("One urma faptei 'Saṃskāra' two.");
  });
});

describe('chain fidelity: first-line indent of the paragraph itself', () => {
  const TWO = '<h2>T</h2><p style="text-indent: 0.7cm" data-first-indent="0.7">Own indent.</p><p>Format indent.</p><p>Format again.</p>';

  it('DOCX, RTF and ODT write the paragraph\'s own 0.7 cm', async () => {
    const { raw } = await outputs(TWO);
    expect(raw.docx).toMatch(/<w:ind w:firstLine="397"\/>(?:(?!<\/w:p>)[\s\S])*Own indent\./);
    expect(raw.rtf).toMatch(/\\fi397\\sl\d+[^\n]*Own indent\./);
    const style = (/<text:p text:style-name="([^"]+)">Own indent\./.exec(raw.odt) || [])[1];
    expect(style).toMatch(/ruler1/);
    expect(raw.odt).toContain(`<style:style style:name="${style}" style:family="paragraph" style:parent-style-name="Text_body"><style:paragraph-properties fo:text-indent="0.7cm"/>`);
    expect(raw.html).toContain('<p style="text-indent: 0.7cm" data-first-indent="0.7">Own indent.</p>');
    expect(raw.epub).toContain('<p style="text-indent: 0.7cm" data-first-indent="0.7">Own indent.</p>');
  });

  it('a paragraph without its own indent still takes the format\'s (negative control)', async () => {
    const { raw } = await outputs(TWO);
    // default format: 0.3 in = 432 twips
    expect(raw.rtf).toMatch(/\\fi432\\sl\d+[^\n]*Format again\./);
    expect(raw.rtf).not.toMatch(/\\fi397[^\n]*Format again\./);
    expect(raw.odt).toContain('<text:p text:style-name="Text_body">Format again.</text:p>');
    expect(raw.docx).toMatch(/<w:ind w:firstLine="432"\/>(?:(?!<\/w:p>)[\s\S])*Format again\./);
  });
});
