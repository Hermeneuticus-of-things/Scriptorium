// DAISY 3 textNCX. Only compiled text is passed here. No files or voices are read.
const JSZip = require('jszip');
const {randomUUID} = require('node:crypto');
const xml = value => String(value ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'')
  .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const meta = (name,val) => `<meta name="${name}" content="${xml(val)}"/>`;
const header = (name,type,file) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE ${name} PUBLIC "-//NISO//DTD ${type}//EN" "http://www.daisy.org/z3986/2005/${file}.dtd">
`;

function blocks(fragment) {
  const rows = [];
  let line = '', rank = 0;
  function flush() {
    const text = line.replace(/\s+/gu,' ').trim();
    if (text) rows.push({text,rank});
    line = '';
  }
  function visit(n) {
    const tag = n.nodeName;
    if (tag === '#text') { line += n.value; return; }
    if (['script','style','template','audio','video'].includes(tag)) return;
    if (tag === 'img') line += ' ' + (n.attrs.find(a=>a.name==='alt')?.value || '') + ' ';
    const boundary = /^(h[1-6]|p|br|div|section|li|aside|td|th|blockquote|pre|figcaption|hr)$/.test(tag);
    if (boundary) flush();
    const previous = rank;
    if (/^h[1-6]$/.test(tag)) rank = Number(tag[1]);
    for (const child of n.childNodes || []) visit(child);
    if (boundary) flush();
    rank = previous;
  }
  visit(fragment);
  flush();
  return rows;
}

async function daisyBook(metaData, bodies) {
  const {parseFragment} = await import('parse5');
  const rows = bodies.flatMap(html=>blocks(parseFragment(html)));
  if (!rows.length) throw Error('DAISY 3: nu există text de exportat.');
  const title = xml(metaData.title || 'Document');
  const author = xml(metaData.author);
  const lang = xml(metaData.language || 'ro');
  const uid = 'urn:uuid:' + randomUUID();
  const common = meta('dtb:uid',uid) + meta('dtb:generator','Pneuma Sofer');
  const root = {children:[],rank:0};
  const stack = [root];
  const refs = [];
  let depth = 1, order = 0;
  for (const [i,row] of rows.entries()) {
    row.id = i+1;
    refs.push(`<text id="s${row.id}" src="book.xml#t${row.id}"/>`);
    if (row.rank || stack.length === 1) {
      while (stack.length > 1 && stack.at(-1).rank >= (row.rank || 1)) stack.pop();
      const section = {rank:row.rank || 1, label:row.rank ? xml(row.text) : title, id:row.id, children:[], lines:[], order:++order};
      stack.at(-1).children.push(section);
      depth = Math.max(depth,stack.length);
      stack.push(section);
    }
    const tag = row.rank ? 'hd' : 'p';
    stack.at(-1).lines.push(`<${tag} id="t${row.id}" smilref="read.smil#s${row.id}">${xml(row.text)}</${tag}>`);
  }
  const level = s => `<level>${s.lines.join('')}${s.children.map(level).join('')}${!s.children.length && s.lines.length===1 && s.lines[0].startsWith('<hd ') ? '<p/>' : ''}</level>`;
  const nav = s => `<navPoint id="n${s.id}" playOrder="${s.order}"><navLabel><text>${s.label}</text></navLabel><content src="read.smil#s${s.id}"/>${s.children.map(nav).join('')}</navPoint>`;
  const zip = new JSZip();
  zip.file('book.xml',header('dtbook','dtbook 2005-3','dtbook-2005-3')+
    `<dtbook xmlns="http://www.daisy.org/z3986/2005/dtbook/" version="2005-3" xml:lang="${lang}"><head>${meta('dtb:uid',uid)}${meta('dc:Title',metaData.title)}${meta('dc:Language',metaData.language || 'ro')}</head><book><bodymatter>${root.children.map(level).join('')}</bodymatter></book></dtbook>`);
  zip.file('read.smil',header('smil','dtbsmil 2005-2','dtbsmil-2005-2')+
    `<smil xmlns="http://www.w3.org/2001/SMIL20/"><head>${common}${meta('dtb:totalElapsedTime','00:00:00')}</head><body><seq id="reading">${refs.join('')}</seq></body></smil>`);
  zip.file('nav.ncx',header('ncx','ncx 2005-1','ncx-2005-1')+
    `<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1" xml:lang="${lang}"><head>${common}${meta('dtb:depth',depth)}${meta('dtb:totalPageCount',0)}${meta('dtb:maxPageNumber',0)}</head><docTitle><text>${title}</text></docTitle><navMap>${root.children.map(nav).join('')}</navMap></ncx>`);
  zip.file('book.opf',`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE package PUBLIC "+//ISBN 0-9673008-1-9//DTD OEB 1.2 Package//EN" "http://openebook.org/dtds/oeb-1.2/oebpkg12.dtd">
<package xmlns="http://openebook.org/namespaces/oeb-package/1.0/" unique-identifier="uid">
<metadata><dc-metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:Identifier id="uid">${uid}</dc:Identifier><dc:Title>${title}</dc:Title><dc:Language>${lang}</dc:Language>
${author ? '<dc:Creator>'+author+'</dc:Creator>' : ''}<dc:Publisher>${xml(metaData.publisher || 'Unpublished')}</dc:Publisher><dc:Date>${new Date().toISOString().slice(0,10)}</dc:Date><dc:Format>ANSI/NISO Z39.86-2005</dc:Format>
</dc-metadata><x-metadata>${meta('dtb:multimediaType','textNCX')}${meta('dtb:multimediaContent','text')}${meta('dtb:totalTime','00:00:00')}${meta('dtb:producer','Pneuma Sofer')}</x-metadata></metadata>
<manifest><item id="ncx" href="nav.ncx" media-type="application/x-dtbncx+xml"/><item id="book" href="book.xml" media-type="application/x-dtbook+xml"/><item id="smil" href="read.smil" media-type="application/smil"/></manifest>
<spine><itemref idref="smil"/></spine></package>`);
  return zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'});
}
module.exports = {daisyBook};
