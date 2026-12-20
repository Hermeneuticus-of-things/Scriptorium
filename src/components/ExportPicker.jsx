import React, { useState } from 'react';

export function exportRows(tree) {
  const rows = [];
  function visit(nodes, depth, parent) {
    for (const n of nodes || []) {
      if (n.root === 'trash' || n.type === 'file') continue;
      const row = { id:n.id, title:n.title, depth, parent, root:n.root, folder:n.type==='folder', ids:[] };
      rows.push(row);
      if (!n.root) row.ids.push(n.id);
      visit(n.children, depth+1, row);
      if (parent) parent.ids.push(...row.ids);
    }
  }
  visit(tree,0,null);
  return rows;
}

export default function ExportPicker({rows, picked, setPicked, mode, setMode, selection, l}) {
  const [expanded, expand] = useState(new Set());
  const [query, search] = useState('');
  const [only, filter] = useState(false);
  const selected = new Set(picked);
  const choose = (ids, add) => {
    const next = new Set(selected);
    for(const id of ids) add ? next.add(id) : next.delete(id);
    setPicked(rows.filter(r=>!r.root && next.has(r.id)).map(r=>r.id));
  };
  const folding = text => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const shown = rows.filter(r=>{
    if (only && !selected.has(r.id)) return false;
    if (query.trim()) return folding(r.title).includes(folding(query.trim()));
    if (only) return true;
    for(let p=r.parent;p;p=p.parent) if(!p.root && !expanded.has(p.id)) return false;
    return true;
  });
  return <section className="export-picker">
    <div className="picker-tools">
      <label>{l('Ce export','Export content')} <select value={mode} onChange={e=>setMode(e.target.value)}>
        <option value="body">{l('Text și note de subsol','Text with footnotes')}</option>
        <option value="text">{l('Text fără note de subsol','Text without footnotes')}</option>
        <option value="footnotes">{l('Doar notele de subsol și de final','Footnotes and endnotes only')}</option>
        <option value="inspector">{l('Doar notele din Inspector','Inspector notes only')}</option>
      </select></label>
      <button type="button" onClick={()=>{setPicked([]);filter(false);search('');}}>{l('Debifează tot','Clear all')}</button>
      <button type="button" disabled={!selection.length} onClick={()=>choose(rows.filter(r=>selection.includes(r.id)).flatMap(r=>r.ids),true)}>{l('Adaugă selecția din proiect','Add project selection')}</button>
    </div>
    <p>{l('Alege documentele sau folosește butonul dosarului pentru tot conținutul lui. Bifele de aici se aplică numai acestui export.','Choose documents or use a folder button to include its contents. These choices apply to this export only.')}</p>
    <div className="picker-tools">
      <button type="button" onClick={()=>expand(new Set(rows.map(r=>r.id)))}>{l('Extinde tot','Expand all')}</button>
      <button type="button" onClick={()=>{expand(new Set());filter(false);search('');}}>{l('Restrânge tot','Collapse all')}</button>
      <input type="search" aria-label={l('Caută titluri','Search titles')} placeholder={l('Caută un titlu, de exemplu Glosar','Search titles, e.g. Glossary')} value={query} onChange={e=>search(e.target.value)}/>
      <label><input type="checkbox" checked={only} onChange={e=>filter(e.target.checked)}/> {l('Arată doar ce am ales','Show chosen items only')} ({picked.length})</label>
    </div>
    <div className="picker-list">
      {shown.length===0 && <p>{l('Niciun rezultat. Verifică filtrele sau bifează documente.','No results. Check the filters or select documents.')}</p>}
      {shown.map(r=>{
        const all=r.ids.every(id=>selected.has(id));
        return <div key={r.id} className="picker-item" style={{paddingInlineStart:Math.min(8,r.depth)*14}}>
          {!r.root && r.ids.length>1 && !only && !query.trim() && <button type="button" aria-label={r.title} aria-expanded={expanded.has(r.id)}
            onClick={()=>expand(old=>{const next=new Set(old); if(!next.delete(r.id))next.add(r.id);return next;})}>{expanded.has(r.id)?'▾':'▸'}</button>}
          {r.root ? <strong>{r.title}</strong> : <label>
            <input type="checkbox" checked={selected.has(r.id)} onChange={e=>choose([r.id],e.target.checked)}/>
            {r.folder ? <strong>{r.title}</strong> : r.title}
          </label>}
          {(r.root || r.ids.length>1) && !!r.ids.length && <button type="button" className="picker-group" onClick={()=>choose(r.ids,!all)}>
            {all?l('Scoate grupul','Remove group'):l('Include tot grupul','Include group')} ({r.ids.length})
          </button>}
        </div>;
      })}
    </div>
  </section>;
}
