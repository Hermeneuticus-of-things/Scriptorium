import { describe,it,expect } from 'vitest';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url),{rendererAck,createAckCache}=require('../lib/renderAck.cjs'),tools=require('../lib/liveTools.cjs');
const h='a'.repeat(64),r='b'.repeat(64),id='doc1',input={id,expected_sha256:h};
const visible={state:'VISIBLE_CURRENT_RENDERER',id,visible:true,equal:true,stable:true,composing:false,prefixMatches:true,rendererSavedSha:h,rendererDocSha:r,expectedDocSha:r};
describe('passive native renderer acknowledgement',()=>{
 it('only accepts visible clean exact disk/render revision',()=>expect(rendererAck(input,visible,h,true)).toMatchObject({state:'ACK_VISIBLE_NATIVE',acknowledged:true,diskSha:h}));
 it('rejects stale cached body or formatting, hidden view, wrong target or expected version',()=>{
 for(const x of [{rendererSavedSha:r},{rendererDocSha:h},{visible:false},{equal:false},{stable:false},{composing:true},{prefixMatches:false},{id:'another'}]){
 expect(rendererAck(input,{...visible,...x},h,true)).toMatchObject({state:'RENDERER_PENDING',acknowledged:false})}
 expect(rendererAck({...input,expected_sha256:r},visible,h,true).acknowledged).toBe(false);
 expect(rendererAck(input,visible,r,true).acknowledged).toBe(false);
 });
 it('never acknowledges hidden/minimized native window',()=>expect(rendererAck(input,visible,h,false).acknowledged).toBe(false));
 it('never acknowledges archived, dirty or unopened view',()=>{
 for(const state of ['NON_MANUSCRIPT_VIEW','NO_DOCUMENT','UNSAVED_OR_CONFLICT','SAVED_NOT_OPEN','RENDERER_NOT_READY']){
 expect(rendererAck(input,{...visible,state},h,true)).toMatchObject({state,acknowledged:false})}
 });
 it('caches only exact visible ACK for same saved SHA, no more than 60 seconds',()=>{
  let now=100000;const cache=createAckCache(()=>now);
  cache.put(rendererAck(input,visible,h,true));expect(cache.get(id,h,true)).toMatchObject({id,diskSha:h,state:'ACK_VISIBLE_NATIVE'});expect(cache.get(id,r,true)).toBeNull();expect(cache.get(id,h,false)).toBeNull();
  now+=60001;expect(cache.get(id,h,true)).toBeNull();cache.put(rendererAck(input,visible,h,true));cache.put(rendererAck(input,visible,h,false));expect(cache.get(id,h,true)).toBeNull();
 });
 it('exposes exact passive tool inputs without prose request',()=>{
 const shape=tools.get_rendered_revision[1];expect(Object.keys(shape)).toEqual(['id','expected_sha256']);expect(shape.expected_sha256.safeParse(h).success).toBe(true);expect(shape.expected_sha256.safeParse('nonsense').success).toBe(false);
 });
});