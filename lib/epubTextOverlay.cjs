// EPUB 3.3 §9.3.2.4: a par without audio delegates rendering to the reading system.
// Keep the original XHTML intact except for missing fragment identifiers.
module.exports = function textOverlay(html, file, parseFragment) {
  const tree = parseFragment(html, {sourceCodeLocationInfo:true});
  const targets = [], edits = [];
  const used = new Set([...html.matchAll(/\bid=["']([^"']+)["']/g)].map(m=>m[1]));
  let serial = 0;
  function collect(n) {
    const tag = n.nodeName;
    if (['script','style','template'].includes(tag) || n.attrs?.some(a=>a.name==='aria-hidden' && a.value==='true')) return;
    if (n.sourceCodeLocation?.startTag && /^(h[1-6]|p|li|dt|dd|td|th|pre|figcaption|caption|address)$/.test(tag)) {
      if (!hasText(n)) return;
      let id = n.attrs.find(a=>a.name==='id')?.value;
      if (!id) {
        do { id = 'tts-'+(++serial); } while (used.has(id));
        used.add(id);
        edits.push([n.sourceCodeLocation.startTag.endOffset-1,' id="'+id+'"']);
      }
      targets.push(id);
      return;
    }
    for (const child of n.childNodes || []) collect(child);
  }
  function hasText(n) {
    if (n.nodeName==='#text') return !!n.value.trim();
    if (n.nodeName==='img') return n.attrs.some(a=>a.name==='alt' && a.value.trim());
    return n.childNodes?.some(hasText);
  }
  collect(tree);
  let at=0, out='';
  for (const [pos,attr] of edits) { out+=html.slice(at,pos)+attr; at=pos; }
  const pars = targets.map((id,i)=>`<par id="r${i+1}"><text src="${file}#${encodeURIComponent(id)}"/></par>`).join('');
  return {html:out+html.slice(at),smil:pars && `<?xml version="1.0" encoding="utf-8"?>
<smil xmlns="http://www.w3.org/ns/SMIL" version="3.0"><body>${pars}</body></smil>`};
};
