'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
function eligible(project,id){
 const root=project.tree?.find(n=>n.root==='draft');
 if(!root)return null;
 const find=n=>n.id===id?n:(n.children||[]).map(find).find(Boolean);
 for(const n of root.children||[]){
  const hit=n.label==='Parte'||n.sectionType==='Parte'?find(n):n.id===id&&parseSeal(n.custom)?n:null;
  if(hit?.type==='text'&&!hit.children?.length)return hit;
 }
 return null;
}
function parseSeal(custom={}){
 const m=String(custom['EC · Versiune sigilată']||'').match(/^([a-f0-9-]{36}) \| ([a-f0-9]{64})$/i);
 if(!m||!hex(m[2]))return null;
 const state=String(custom['EC · Stare editorială']||'');
 const counts=Object.fromEntries([...state.matchAll(/\b([A-Z_]{3,}):\s*(\d+)\b/g)].map(m=>[m[1],Number(m[2])]));
 const circuits=String(custom['EC · Dovezi circuite']||'');
 const routes=circuits.split(/\r?\n/).filter(v=>/^[A-Z_]+ · [A-Z_]+ · /u.test(v));
 const sourceOpen=routes.filter(v=>v.includes(' · SURSĂ DESCHISĂ · ')).length;
 return {runId:m[1],bodySha:m[2],counts,sourceOpen,routes:routes.length};
}
function readEditorialStatus(dir,id,io=fs){
 if(typeof id!=='string'||!/^[A-Za-z0-9_-]{1,120}$/.test(id))throw Error('INVALID_DOCUMENT_ID');
 const meta=path.join(dir,'project.json'),raw=io.readFileSync(meta);
 const project=JSON.parse(raw.toString('utf8').replace(/^\uFEFF/,''));
 if(!(project.customFields||[]).some(f=>f.title==='EC · Versiune sigilată'))return {eligible:false};
 const node=eligible(project,id);if(!node)return {eligible:false};
 const file=path.join(dir,'docs',id+'.html');
 let fd,first,second,bytes;
 try{fd=io.openSync(file,'r');first=io.fstatSync(fd);bytes=io.readFileSync(fd);second=io.fstatSync(fd);}
 catch(e){if(e.code==='ENOENT')return {eligible:true,id,readPending:true};throw e;}
 finally{if(fd!==undefined)io.closeSync(fd);}
 const current=io.statSync(file);
 const same=(a,b)=>a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.ino===b.ino;
 if(!same(first,second)||!same(second,current)||sha(raw)!==sha(io.readFileSync(meta)))return {eligible:true,id,readPending:true};
 const savedSha=sha(bytes),seal=parseSeal(node.custom);
 return {eligible:true,id,savedSha,savedAt:new Date(second.mtimeMs).toISOString(),checkedAt:new Date().toISOString(),seal,status:!seal?'UNSEALED':seal.bodySha===savedSha?'SEALED_MATCH':'SAVED_AUDIT_PENDING'};
}
module.exports={eligible,parseSeal,readEditorialStatus};
