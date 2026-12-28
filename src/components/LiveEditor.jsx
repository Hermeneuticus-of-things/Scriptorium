import React,{useEffect,useRef,useState} from 'react';
import {flatten} from '../lib/tree.js';
import './live.css';

function locate(editor,passage,highlight){
  const found=[];
  editor.state.doc.descendants((node,pos)=>{
    if(!node.isText)return;
    for(let i=node.text.indexOf(passage);i!==-1;i=node.text.indexOf(passage,i+1)){
      found.push(pos+i);if(found.length>1)break;
    }
  });
  if(found.length!==1)throw Error('Unique text span required');
  const start=editor.view.domAtPos(found[0]),end=editor.view.domAtPos(found[0]+passage.length);
  const range=document.createRange();
  range.setStart(start.node,start.offset);range.setEnd(end.node,end.offset);
  range.startContainer.parentElement?.scrollIntoView({block:'center'});
  if(highlight&&globalThis.Highlight){
    const mark=new Highlight(range);
    CSS.highlights.set('pneuma-live',mark);
    setTimeout(()=>{if(CSS.highlights.get('pneuma-live')===mark)CSS.highlights.delete('pneuma-live');},4000);
  }
  return {found:true,highlighted:Boolean(highlight&&globalThis.Highlight)};
}

export default function LiveEditor({api,dir,project,selectedId,view,editorRefs,dirty,saved,apply,english}){
  const [state,set]=useState(null), [error,setError]=useState('');
  const handler=useRef(),busy=useRef(new Set());
  const current = useRef();
  current.current = {dirty,selectedId};
  useEffect(()=>{
    if (!api.visibleRevision) return;
    let stopped=false, running=false, timer;
    const publish = detail => window.dispatchEvent(new CustomEvent('editorial-visible',{detail}));
    const check=async()=>{
      if (running || stopped) return;
      running=true;
      try {
        const result=await handler.current({name:'get_rendered_revision',args:{id:selectedId}});
        if (stopped) return;
        if (document.hidden || current.current.dirty(selectedId) || result.id!==selectedId)
          result.state='UNSAVED_OR_CONFLICT';
        const proof=await api.visibleRevision(dir,result);
        if (!stopped && !current.current.dirty(selectedId)) publish(proof);
      } catch { if (!stopped) publish(null); }
      finally { running=false; }
    };
    const invalidate=()=>{
      publish(null);
      api.visibleRevision(dir,null).catch(()=>{});
      clearTimeout(timer);
      timer=setTimeout(check,900);
    };
    const interval=setInterval(check,20000);
    document.addEventListener('visibilitychange',invalidate);
    const input=e=>{if(e.target?.closest?.('.ProseMirror')) invalidate();};
    document.addEventListener('input',input,true);
    invalidate();
    return ()=>{
      stopped=true;
      clearTimeout(timer);
      clearInterval(interval);
      document.removeEventListener('visibilitychange',invalidate);
      document.removeEventListener('input',input,true);
      publish(null);
      api.visibleRevision(dir,null).catch(()=>{});
    };
  },[api,dir,selectedId,view]);
  const label=(ro,en)=>english?en:ro;
  handler.current=async({name,args})=>{
    const docs=flatten(project.tree.find(n=>n.root==='draft')?.children||[]).filter(n=>n.type==='text').map(({id,title})=>({id,title}));
    const doc=docs.find(d=>d.id===selectedId);
    const editor=editorRefs.current.get(selectedId)?.editor;
    const ready=!!doc&&!!editor&&!editor.isDestroyed&&editor.view.dom.isConnected;
    // New passive acknowledgement intentionally precedes any flush of local author edits.
    if(name==='get_rendered_revision'){
      const id=doc?.id||null;
      if(!doc)return {id:null,selectedId,view,state:selectedId?'NON_MANUSCRIPT_VIEW':'NO_DOCUMENT'};
      if(args.id && id!==args.id)return {id,view,state:'SAVED_NOT_OPEN'};
      const handle=editorRefs.current.get(id);
      if(!ready||!handle?.getRenderRevision)return {id,view,state:'RENDERER_NOT_READY'};
      if(dirty(id)||busy.current.has(id)||editor.view.composing)return {id,view,state:'UNSAVED_OR_CONFLICT'};
      const raw=saved(id);
      if(typeof raw!=='string')return {id,view,state:'RENDERER_BASE_UNAVAILABLE'};
      const result=await handle.getRenderRevision(raw);
      if(!result||dirty(id)||busy.current.has(id)||editor.view.composing||result.composing||!result.stable||
        saved(id)!==raw)return {id,view,state:'UNSAVED_OR_CONFLICT'};
      return {id,view,...result,state:result.equal&&result.visible?'VISIBLE_CURRENT_RENDERER':'RENDERER_PENDING'};
    }
    if(['get_unsaved_status','get_active_document','get_editor_state','get_selection','get_cursor_context'].includes(name)){
      for(const handle of editorRefs.current.values())handle.flush?.();
    }
    const unsaved=dirty(selectedId)||busy.current.has(selectedId);
    if(name==='get_editor_state')return {view,active:doc?.id||null,ready,unsaved};
    if(name==='get_unsaved_status')return {unsaved,any:dirty()||busy.current.size>0};
    if(name==='list_binder')return {documents:docs};
    if(name==='get_active_document')return doc?{...doc,unsaved}:{id:null};
    if(name==='get_document_context'){
      const i=docs.findIndex(d=>d.id===(args.id||selectedId));
      if(i<0)throw Error('Not a manuscript document');
      return {current:docs[i],previous:docs[i-1]||null,next:docs[i+1]||null};
    }
    if(name==='commit'){
      const {id,proposal}=args;
      const handles=[id,'split:'+id,'copy:'+id].map(k=>editorRefs.current.get(k)).filter(Boolean);
      for(const h of handles)h.flush?.();
      if(!docs.some(d=>d.id===id)||busy.current.has(id)||dirty(id)||handles.some(h=>h.editor?.view.composing||!h.editor?.isEditable))throw Error('Local edits, lock or conflict. Save first.');
      const base=saved(id);
      if(typeof base==='string'){
        const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(base));
        const sha=[...new Uint8Array(hash)].map(v=>v.toString(16).padStart(2,'0')).join('');
        if(sha!==args.expected||dirty(id)||busy.current.has(id))throw Error('Stale editor');
      }
      busy.current.add(id);
      const editors=handles.map(h=>h.editor);
      try{
        for(const ed of editors)ed.setEditable(false,false);
        const result=await api.liveCommit(dir,proposal);
        if(dirty(id))return {visible:false};
        apply(id,result.html);
        const main=editorRefs.current.get(id)?.editor;
        const visible=!!main&&!main.isDestroyed&&main.view.dom.isConnected&&main.view.dom.getClientRects().length>0;
        return {visible};
      }finally{
        for(const ed of editors)if(!ed.isDestroyed)ed.setEditable(true,false);
        busy.current.delete(id);
      }
    }
    if(!ready)throw Error('Open a manuscript text in the main editor');
    if(name==='highlight_passage'||name==='reveal_passage'){
      if(doc.id!==args.id)throw Error('Select the target document first');
      return locate(editor,args.passage,name==='highlight_passage');
    }
    const {selection:{from,to,head},doc:body}=editor.state;
    if(name==='get_selection'){
      if(to-from>32000)throw Error('Selection too large');
      return {id:doc.id,from,to,unsaved,text:body.textBetween(from,to,'\n')};
    }
    if(name==='get_cursor_context')return {id:doc.id,head,unsaved,before:body.textBetween(Math.max(0,head-args.radius),head,'\n'),after:body.textBetween(head,Math.min(body.content.size,head+args.radius),'\n')};
    throw Error('Unsupported request');
  };
  useEffect(()=>{
    if(!dir||!api.onLiveRequest)return;
    const off=api.onLiveRequest(async msg=>{
      if(msg.dir!==dir)return;
      const reply={ticket:msg.ticket};
      try{reply.data=await handler.current(msg);}
      catch(e){reply.error=msg.name==='commit'?'Not applied or unconfirmed. Verify local changes and proposal status.':'Editor context unavailable';}
      await api.liveReply(dir,reply).catch(()=>{});
    });
    const offState=api.onLiveState(set);
    return ()=>{off();offState();};
  },[api,dir]);
  const command=async(action,proposal)=>{
    setError('');
    try{set(await api.liveControl(dir,{action,proposal}));}
    catch(e){setError(e.message);}
  };
  const rows=state?.proposals||[];
  const [picked,select]=useState([]);
  useEffect(()=>{
    if(!rows.length)return;
    const timer=setInterval(()=>command('state'),5000);
    return ()=>clearInterval(timer);
  },[rows.length,dir]);
  if(!state?.agents?.length)return null;
  return <aside className="live-review" aria-label="MCP Live">
    <button type="button" onClick={()=>command(state.paused?'resume':'pause')}>{state.paused?label('Reia scrierea MCP','Resume MCP writes'):label('Suspendă scrierea MCP','Pause MCP writes')}</button>
    {rows.length>1&&<button type="button" disabled={state.paused} onClick={async()=>{for(const r of rows)if(!picked.length||picked.includes(r.proposal))await command('accept',r.proposal);select([]);}}>{picked.length?label('Acceptă selecția','Accept selected'):label('Acceptă toate','Accept all')}</button>}
    {rows.map(r=><article key={r.proposal}>
      {rows.length>1&&<input type="checkbox" aria-label={label('Selectează propunerea','Select proposal')} checked={picked.includes(r.proposal)} onChange={e=>select(e.target.checked?[...picked,r.proposal]:picked.filter(k=>k!==r.proposal))}/>}
      <strong>{r.agent} · {r.session} · {flatten(project.tree).find(n=>n.id===r.id)?.title}</strong>
      <del>{r.before}</del><ins>{r.after}</ins>
      <button type="button" disabled={state.paused} onClick={()=>command('accept',r.proposal)}>{label('Acceptă','Accept')}</button>
      <button type="button" onClick={()=>command('reject',r.proposal)}>{label('Respinge','Reject')}</button>
    </article>)}
    {error&&<p role="alert">{error}</p>}
  </aside>;
}
