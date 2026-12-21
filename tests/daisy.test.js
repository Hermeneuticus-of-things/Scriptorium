import {it,expect} from 'vitest';
import JSZip from 'jszip';
import {XMLValidator} from 'fast-xml-parser';
import {daisyBook} from '../lib/daisy.cjs';

it('links the NCX, text-only SMIL and DTBook in reading order', async()=>{
  const data = await daisyBook({title:'Știință & joc',language:'ro'},[
    '<h1>Carte</h1><h2>Început</h2><p>Unu <b>și</b> doi.</p><img alt="Hartă" src="x"/>',
    '<h2>Final</h2><p>Ultima pagină</p>'
  ]);
  const zip = await JSZip.loadAsync(data);
  expect(Object.keys(zip.files).sort()).toEqual(['book.opf','book.xml','nav.ncx','read.smil']);
  const [book,nav,read,opf]=await Promise.all(['book.xml','nav.ncx','read.smil','book.opf'].map(n=>zip.file(n).async('string')));
  for(const file of [book,nav,read,opf]) expect(XMLValidator.validate(file)).toBe(true);
  expect(book).toContain('Unu și doi.');
  expect(book).toContain('Hartă');
  expect(opf).toContain('textNCX');
  expect(read).not.toContain('<audio');
  const ids=(s,re)=>Array.from(s.matchAll(re),m=>m[1]);
  expect(ids(read,/book\.xml#t(\d+)/g)).toEqual(['1','2','3','4','5','6']);
  expect(ids(book,/read\.smil#s(\d+)/g)).toEqual(ids(read,/id="s(\d+)"/g));
  expect(ids(nav,/read\.smil#s(\d+)/g)).toEqual(['1','2','5']);
  expect(nav).toContain('name="dtb:depth" content="2"');
});
it('rejects empty books',async()=>{
  await expect(daisyBook({},['<p></p>'])).rejects.toThrow('DAISY');
});
