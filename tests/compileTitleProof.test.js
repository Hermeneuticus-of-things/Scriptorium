import { describe, expect, it } from 'vitest';
import compile from '../lib/compile.cjs';
import formats from '../lib/compileFormats.cjs';
import fixture from './fixtures/compileFixture.cjs';
import JSZip from 'jszip';

describe('pre-export title proof', () => {
  const titleProject = () => {
    const p = fixture.project();
    const [page, part] = p.tree[0].children;
    const ch = part.children[0];
    ch.canonicalBodyHeading = 'Initial';
    page.title = 'Cuprins manual';
    return p;
  };
  const read = id => ({
    c1: '<h1>Initial</h1><p>Body</p>',
    s1: '<h1>Different</h1><p>Body</p><h2>Inner</h2>',
    tp: '<h1>Cuprins manual</h1><p>Old list</p>',
  })[id] || fixture.read(id);
  it('reports the same selected headings and contents as HTML export', async () => {
    const p = titleProject();
    const o = fixture.options(formats, 'manuscris', { tocSettings: { depth: 3, title: 'Contents' } });
    const checked = compile.compileTitleProof(p, read, 'html', o);
    const html = await compile.compile(p, read, 'html', o);
    const text = (value) => value.replace(/<[^>]+>/g, '');
    const toc = html.match(/<nav class="toc">[\s\S]*?<\/nav>/)[0];
    expect(checked.entries.map(x => x.title)).toEqual(Array.from(toc.matchAll(/<a href="#[^"]+">([\s\S]*?)<\/a>/g), m => text(m[1])));
    expect(checked.rows.find(x => x.id === 'c1').flags).toContain('old');
    expect(checked.rows.find(x => x.id === 's1').flags).toContain('manual');
    expect(checked.rows.find(x => x.id === 'tp').flags).toContain('toc');
    expect(checked.rows.find(x => x.id === 's1').sourceHeadings.map(h => h.text)).toEqual(['Different', 'Inner']);
    expect(html).not.toContain('>Initial<');
    const excluded = compile.compileTitleProof(p, read, 'html', { ...o, ids: ['s2'], frontMatterId: null, backMatterId: null, toc: false });
    expect(excluded.rows.map(x => x.id)).toEqual(['s2']);
    expect(excluded.entries).toEqual([]);
  });
  it('uses EPUB navigation even when the ordinary contents is disabled', async () => {
    const p = titleProject();
    const o = fixture.options(formats, 'manuscris', { toc: false, tocSettings: { depth: 2, title: 'Contents' } });
    const checked = compile.compileTitleProof(p, read, 'epub', o);
    const epub = await JSZip.loadAsync(await compile.compile(p, read, 'epub', o));
    const nav = await epub.file('OEBPS/nav.xhtml').async('string');
    expect(checked.entries.map(x => x.title)).toEqual(Array.from(nav.matchAll(/<a href="[^"]+">([^<]+)<\/a>/g), m => m[1]));
  });
});
