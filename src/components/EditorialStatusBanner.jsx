import React, {useEffect,useState} from 'react';
import {getLanguage} from '../lib/i18n.js';
import {documentOrigins} from '../lib/documentOrigin.js';
import '../editorial-status-banner.css';
export default function EditorialStatusBanner({api,dir,project,node,isLocallyDirty}) {
 const id=node?.id;
 const applies=Boolean(id&&node.type==='text'&&documentOrigins(project.tree).get(id)==='draft'&&(project.customFields||[]).some(f=>f.title==='EC · Versiune sigilată'));
 const localSeal=node?.custom?.['EC · Versiune sigilată'];
 const [result,setResult]=useState(null),[failed,setFailed]=useState(false);
 const en=getLanguage()==='en', L=(ro,english)=>en?english:ro;
 useEffect(()=>{
   if(!applies||!api?.editorialStatus)return undefined;
   let stopped=false,running=false,again=false,timer;
   const refresh=async()=>{
     if(stopped)return;
     if(running){again=true;return;}
     running=true;
     try{const r=await api.editorialStatus(dir,id);if(!stopped){setResult(r);setFailed(false);}}
     catch{if(!stopped){setResult(null);setFailed(true);}}
     finally{running=false;if(again&&!stopped){again=false;void refresh();}}
   };
   const schedule=()=>{clearTimeout(timer);timer=setTimeout(refresh,150);};
   setResult(null);setFailed(false);void refresh();
   const interval=setInterval(refresh,30_000);
   const off=api.onProjectChanged?.(event=>{
     if(event?.dir===dir&&(event.offline||event.online||!event.files?.length||event.files.some(f=>f==='project.json'||f.replace(/\\/g,'/').endsWith('/'+id+'.html'))))schedule();
   });
   return()=>{stopped=true;clearTimeout(timer);clearInterval(interval);off?.();};
 },[dir,id,applies,api,localSeal]);
 if(!applies||result?.eligible===false)return null;
 const r=result?.id===id?result:null;
 if(!localSeal&&!r?.seal&&!r?.savedSha)return null;
 const short=x=>x?x.slice(0,12)+'…':L('indisponibil','unavailable');
 const time=x=>x?new Date(x).toLocaleString(en?'en-GB':'ro-RO'):L('neconfirmată','unconfirmed');
 const fallback=localSeal?.split(' | ')||[];
 const seal=r?.seal,run=seal?.runId||fallback[0],sealedSha=seal?.bodySha||fallback[1];
 const dirty=Boolean(isLocallyDirty?.(id));
 const nativeMatch=r?.status==='SEALED_MATCH'&&!r?.readPending;
 const ack=!dirty&&r?.rendererAck&&r.rendererAck.id===id&&r.rendererAck.diskSha===r.savedSha?r.rendererAck:null;
 return <section className="ec-inspector-banner" data-ec-native-state={r?.status||'PENDING'} aria-label={L('Starea Editorial Core','Editorial Core status')}>
   <div className="ec-inspector-title"><strong>EDITORIAL CORE</strong><span className={'ec-inspector-pill '+(nativeMatch?'match':'pending')}>{nativeMatch?L('Text salvat = sigiliu','Saved text = seal'):L('Audit în așteptare','Audit pending')}</span></div>
   <div className="ec-inspector-detail">{dirty?L('Editare locală nesalvată; renderer în așteptare','Unsaved local edit; renderer pending'):ack?L('Renderer confirmat la ','Renderer confirmed at ')+time(ack.at):L('Renderer neconfirmat','Renderer unconfirmed')}{r?.readPending||failed?' · '+L('Recitire în așteptare','Readback pending'):''}</div>
   <details>
     <summary>{L('Detalii de verificare','Verification details')}</summary>
   <div><strong>{L('Text salvat','Saved text')}</strong> <code title={r?.savedSha||''}>{short(r?.savedSha)}</code> · {time(r?.savedAt)}</div>
   <div><strong>{L('Ultimul audit sigilat','Latest sealed audit')}</strong> <code title={sealedSha||''}>{short(sealedSha)}</code> <span title={run||''}>{run?(run.slice(0,8)+'…'):''}</span></div>
   {seal&&<div className="ec-inspector-detail"><strong>{L('Semnale din ultimul audit','Signals from latest audit')}: </strong>{Object.entries(seal.counts||{}).map(([k,v])=>k+': '+v).join(' · ')||L('Fără semnale localizate în audit','No localized audit signals')} · <strong>{L('Surse deschise','Open sources')}: {seal.routes===11?seal.sourceOpen+'/'+seal.routes:L('neconfirmate','unconfirmed')}</strong></div>}
   {r?.checkedAt&&<small>{L('Verificat la','Checked at')} {time(r.checkedAt)}</small>}
   </details>
 </section>;
}
