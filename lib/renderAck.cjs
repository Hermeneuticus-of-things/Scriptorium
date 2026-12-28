'use strict';
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
function rendererAck(input,result,diskSha,windowVisible){
 const target=input.id||result.id;
 const out={...result,acknowledged:false};
 if(!target||result.state==='NON_MANUSCRIPT_VIEW'||result.state==='NO_DOCUMENT')return out;
 out.diskSha=diskSha;
 if(result.state!=='VISIBLE_CURRENT_RENDERER')return out;
 const ack=windowVisible===true&&result.id===target&&result.visible===true&&result.equal===true&&result.stable===true&&result.composing!==true&&result.prefixMatches===true&&
   hex(diskSha)&&result.rendererSavedSha===diskSha&&(!input.expected_sha256||input.expected_sha256===diskSha)&&
   hex(result.rendererDocSha)&&result.rendererDocSha===result.expectedDocSha;
 return {...out,acknowledged:ack,state:ack?'ACK_VISIBLE_NATIVE':'RENDERER_PENDING'};
}
function createAckCache(now=Date.now,maxAge=60000){
 let last=null;
 return {
  put(result){last=result?.acknowledged===true&&result.state==='ACK_VISIBLE_NATIVE'&&typeof result.id==='string'&&hex(result.diskSha)?{id:result.id,diskSha:result.diskSha,at:new Date(now()).toISOString(),atMs:now()}:null;},
  get(id,sha,windowVisible){if(!last||windowVisible!==true||last.id!==id||last.diskSha!==sha||now()-last.atMs<0||now()-last.atMs>maxAge)return null;return {id:last.id,diskSha:last.diskSha,at:last.at,state:'ACK_VISIBLE_NATIVE'};},
  clear(){last=null;}
 };
}
module.exports={rendererAck,createAckCache};