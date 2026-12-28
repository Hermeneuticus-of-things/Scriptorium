import React, {useEffect, useState} from 'react';
import {flatten} from '../lib/tree.js';
import {getLanguage} from '../lib/i18n.js';

export default function EditorialExchange({api, dir, node, project, authorName, dirty, onOpen}) {
  const l = (ro,en) => getLanguage()==='en' ? en : ro;
  const [proof, setProof] = useState(null);
  const [rows, setRows] = useState([]);
  const [scope,setScope] = useState('document');
  const [reply,setReply] = useState(null);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [body,setBody] = useState('');
  const docs = flatten(project.tree.find(n=>n.root==='draft')?.children||[]).filter(n=>n.type==='text');
  const inDraft = docs.some(d=>d.id===node.id);
  const matches = r => !r.refs.length || r.refs.some(a=>a.doc===node.id);
  useEffect(()=>{
    let stopped=false;
    const receive=e=>setProof(e.detail?.id===node.id ? e.detail : null);
    window.addEventListener('editorial-visible',receive);
    const load=async()=>{
      try {
        const list=await api.editorialExchange(dir);
        if (!stopped) setRows(list);
      } catch(e) { if (!stopped) setError(e.message); }
    };
    load();
    const timer=setInterval(load,20000);
    const expire=setInterval(()=>setProof(p=>p && Date.now()-Date.parse(p.at)<55000 ? p : null),3000);
    return ()=>{stopped=true;clearInterval(timer);clearInterval(expire);window.removeEventListener('editorial-visible',receive);};
  },[api,dir,node.id]);
  async function submit(e){
    e.preventDefault();
    if (busy) return;
    const f=new FormData(e.currentTarget);
    const kind=reply?.scope || (inDraft ? scope : 'project');
    const refs=reply ? reply.refs.map(({doc,paragraph,digest})=>({doc,paragraph,digest}))
      : kind==='project' ? [] : kind==='document' ? [{doc:node.id}]
      : [{doc:node.id,paragraph:Number(f.get('from'))}];
    if (!reply && kind==='idea') refs.push({doc:f.get('target'),paragraph:Number(f.get('to'))});
    if (refs.some(r=>dirty?.(r.doc))) return setError(l('Salvează mai întâi documentul.','Save your document first.'));
    setBusy(true);
    try {
      const change={op:crypto.randomUUID(),id:reply?.id || crypto.randomUUID(),expected:reply?.version || 0,
        scope:kind, refs, text:body, author:f.get('author'), signal:f.get('signal'),
        reference:reply?.reference || f.get('reference') || undefined};
      await api.editorialExchange(dir, change);
      setBody('');setReply(null);setError('');
      setRows(await api.editorialExchange(dir));
    } catch(err){setError(err.message);}
    finally {setBusy(false);}
  }
  return <div className="fields editorial-exchange">
    {inDraft && <small data-render-state={dirty?.(node.id) ? 'CONFLICT' : proof?.state}>
      {dirty?.(node.id) ? l('Editare locală în curs','Local edits pending') :
        proof?.state==='ACK_VISIBLE_NATIVE' ? <span title={proof.rendererDocSha}>
          {l('Afișare confirmată','Display verified')} · {proof.rendererDocSha.slice(0,10)} · {new Date(proof.at).toLocaleTimeString()}
        </span> : l('Afișare neconfirmată','Display pending')}
      {proof?.diskSha && <span title={proof.diskSha}> · {l('Salvat','Saved')} {proof.diskSha.slice(0,10)}</span>}
    </small>}
    <details>
      <summary>{l('Observații și conexiuni între idei','Feedback and idea connections')} ({rows.filter(matches).length})</summary>
      {rows.filter(matches).map(row=><article key={row.id}>
        <strong>{row.state} · {row.author}</strong> <small>v{row.version} · {row.origin}</small>
        {row.history?.map(h=><p key={h.version}><small>{h.author} · v{h.version} · {h.signal}</small> {h.text}</p>)}
        <div>{row.reference}</div><p>{row.text}</p>
        {row.refs.map(a=><button type="button" key={a.anchorId} disabled={a.stale} title={a.anchorId}
          onClick={()=>onOpen?.(a.doc)}>{docs.find(d=>d.id===a.doc)?.title || a.doc} {a.paragraph && '¶'+a.paragraph}</button>)}
        <button type="button" disabled={row.state==='STALE'||busy} onClick={()=>setReply(row)}>{l('Răspunde','Reply')}</button>
      </article>)}
      <form className="fields" onSubmit={submit}>
        {reply ? <button type="button" onClick={()=>setReply(null)}>{l('Anulează răspunsul','Cancel reply')} v{reply.version}</button> :
          <label>{l('Domeniu','Scope')}<select name="scope" value={inDraft?scope:'project'} onChange={e=>setScope(e.target.value)}>
            <option value="project">{l('Proiect','Project')}</option>
            {inDraft && <><option value="document">Document</option><option value="paragraph">{l('Paragraf','Paragraph')}</option>
              <option value="idea">{l('Conexiune între idei','Idea connection')}</option></>}
          </select></label>}
        {!reply && inDraft && ['idea','paragraph'].includes(scope) && <label>{l('Paragraf sursă','Source paragraph')}<input name="from" required type="number" min="1"/></label>}
        {!reply && inDraft && scope==='idea' && <>
          <label>{l('Document țintă','Target document')}<select name="target" required>
            {docs.filter(d=>d.id!==node.id).map(d=><option key={d.id} value={d.id}>{d.title}</option>)}
          </select></label>
          <label>{l('Paragraf țintă','Target paragraph')}<input name="to" required type="number" min="1"/></label>
          <label>{l('Referință','Reference')}<input name="reference" required maxLength={500}/></label>
        </>}
        <label>{l('Autor','Author')}<input name="author" required defaultValue={authorName} maxLength={500}/></label>
        <label>{l('Observație sau motiv','Observation or reason')}<textarea name="feedback" required value={body} onChange={e=>setBody(e.target.value)} maxLength={8000}/></label>
        <label>{l('Stare','State')}<select name="signal"><option>OPEN</option><option>REVISE</option><option>RESOLVED</option></select></label>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} type="submit">{l('Salvează observația','Save feedback')}</button>
      </form>
    </details>
  </div>;
}
