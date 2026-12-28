import {it,expect} from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const store=require('../lib/store.cjs');
const {exchange}=require('../lib/editorialExchange.cjs');
const {collectSections}=require('../lib/compile.cjs');

function fixture(test){
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'exchange-'));
  try {
    const dir=path.join(tmp,'Test.scribner');
    const project=store.createProject(dir,'Test','blank');
    const a=store.newNode('text','A'), b=store.newNode('text','B');
    project.tree.find(n=>n.root==='draft').children=[a,b];
    store.saveProject(dir,project);
    store.writeDoc(dir,a.id,'docs','<p>One</p>');
    store.writeDoc(dir,b.id,'docs','<p>Two</p>');
    const m={id:randomUUID(),op:randomUUID(),expected:0,author:'Reader',scope:'idea',
      text:'Shared premise',reference:'Source A',signal:'OPEN',
      refs:[a,b].map(n=>({doc:n.id,paragraph:1}))};
    test(dir,m,a.id,b.id,project);
  } finally {fs.rmSync(tmp,{recursive:true,force:true});}
}
it('preserves IDs across reordering and invalidates ambiguous or changed paragraphs',()=>fixture((dir,m,a,b)=>{
  const first=exchange(dir,m);
  store.writeDoc(dir,a,'docs','<p>New</p><p>One</p>');
  const moved=exchange(dir)[0];
  expect(moved.refs[0]).toMatchObject({paragraph:2,anchorId:first.refs[0].anchorId});
  store.writeDoc(dir,b,'docs','<p>Two</p><p>Two</p>');
  expect(exchange(dir)[0].state).toBe('STALE');
  store.writeDoc(dir,b,'docs','<p>Changed</p>');
  expect(exchange(dir)[0].state).toBe('STALE');
  expect(()=>exchange(dir,{...m,op:randomUUID(),expected:1})).toThrow('ANCHOR_CONFLICT');
}));
it('round trips replies without reapplying retries or overwriting newer input',()=>fixture((dir,m,a,b,p)=>{
  const compile=()=>collectSections(p,id=>store.readDoc(dir,id));
  const before=compile(), project=fs.readFileSync(path.join(dir,'project.json'));
  expect(exchange(dir)).toEqual([]);
  expect(exchange(dir,m)).toEqual(exchange(dir,m));
  const answer={...m,text:'Recheck',author:'Reviewer',op:randomUUID(),expected:1,signal:'REVISE'};
  exchange(dir,answer,'Live:reviewer');
  expect(exchange(dir)[0]).toMatchObject({origin:'Live:reviewer',version:2,state:'REVISE'});
  expect(()=>exchange(dir,{...answer,op:randomUUID()})).toThrow('VERSION_CONFLICT');
  expect(()=>exchange(dir,{...m,text:'other'})).toThrow('OP_REUSED');
  expect(compile()).toEqual(before);
  expect(fs.readFileSync(path.join(dir,'project.json'))).toEqual(project);
}));
it('separates project, document and paragraph and refuses outside paths',()=>fixture((dir,m,a)=>{
  for (const [scope,refs] of [['project',[]],['document',[{doc:a}]],['paragraph',[{doc:a,paragraph:1}]]])
    exchange(dir,{...m,scope,refs,id:randomUUID(),op:randomUUID()});
  expect(exchange(dir)).toHaveLength(3);
  expect(()=>exchange(dir,{...m,refs:[{doc:'../a'}]})).toThrow();
  expect(()=>exchange(dir,{...m,refs:[{doc:'outside',paragraph:1},m.refs[1]]})).toThrow('STALE');
}));
