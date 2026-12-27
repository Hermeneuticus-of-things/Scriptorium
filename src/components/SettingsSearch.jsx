import React, {useEffect,useState,useRef} from 'react';
import {settingsRows,findSettings,commandRows} from '../lib/settingsSearch.js';
import {t} from '../lib/i18n.js';
export function SettingsSearch({rows,onPick,placeholder='Caută în setări…',initialQuery='',showEmpty=false}){
 const [q,setQ]=useState(initialQuery), [at,setAt]=useState(0);
 const results=findSettings(rows,q,showEmpty), input=useRef(null);
 const pick=r=>{if(r&&!r.disabled)onPick(r);};
 return <div className="setting-search" onChange={e=>e.stopPropagation()}>
 <input ref={input} aria-label={placeholder} placeholder={placeholder} value={q} onChange={e=>{setQ(e.target.value);setAt(0);}} onKeyDown={e=>{
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();setAt(i=>Math.max(0,Math.min(results.length-1,i+(e.key==='ArrowDown'?1:-1))));}
 if(e.key==='Enter'){e.preventDefault();pick(results[at]);}
 }}/>
 <div role="region" aria-label="Rezultatele căutării" style={{maxHeight:'35vh',overflow:'auto'}}>
 {results.map((r,i)=><button type="button" key={r.id} disabled={r.disabled} onMouseEnter={()=>setAt(i)} onClick={()=>pick(r)}
 style={{display:'block',textAlign:'left',width:'100%',padding:'8px',margin:'3px 0',outline:i===at?'2px solid var(--accent,#3888d0)':undefined}}>
 <strong>{r.label}</strong><br/><small>{r.path}{r.shortcut?' · '+r.shortcut:''}</small><br/><small className="muted">{r.description}</small></button>)}
 {q.trim()&&!results.length&&<p className="muted">Niciun rezultat.</p>}
 </div></div>;
}
export function SettingsHub({project,commands,mode,onPick,onClose}){
 const rows=mode==='commands'?commandRows(commands):settingsRows({project:Boolean(project)});
 return <div className="modal-backdrop" onClick={onClose}><div className="modal settings-dialog" role="dialog" aria-label={mode==='commands'?'Caută comenzi':'Setări'} onClick={e=>e.stopPropagation()}>
 <h2>{mode==='commands'?'Caută comenzi':'Setări'}</h2>
 {mode!=='commands'&&<><h3>Setări aplicație</h3><button onClick={()=>onPick(rows.find(r=>r.id==='app.general'))}>Deschide setările aplicației</button>
 <h3>Setări proiect</h3><button disabled={!project} onClick={()=>onPick(rows.find(r=>r.id==='project.proiect'))}>Deschide setările proiectului</button></>}
 <SettingsSearch rows={rows} onPick={onPick} placeholder={mode==='commands'?'Caută comenzi, meniuri, scurtături…':'Caută setări, conexiuni, backup…'} showEmpty={mode!=='commands'}/>
 <button onClick={onClose}>{t('btn.close')}</button></div></div>;
}
export function useSettingTarget(ref,target,dependency){
 useEffect(()=>{if(!target||!ref.current)return;
 const nodes=Array.from(ref.current.querySelectorAll('[data-setting-id]'));
 const node=nodes.find(n=>n.dataset.settingId===target);
 if(!node)return;
 node.scrollIntoView({block:'center'});
 node.classList.add('setting-search-target');
 const prior=node.style.outline, priorOffset=node.style.outlineOffset;
 node.style.outline='2px solid var(--accent,#3888d0)';node.style.outlineOffset='3px';
 return()=>{node.classList.remove('setting-search-target');node.style.outline=prior;node.style.outlineOffset=priorOffset;};
 },[ref,target,dependency]);
}
