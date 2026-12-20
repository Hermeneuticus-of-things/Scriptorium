import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import store from '../../lib/store.cjs';
import preferences from '../../lib/auditPreferences.cjs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const base = fs.mkdtempSync(path.join(os.tmpdir(),'pneuma-audit-'));
function book(name, html) {
  const dir = path.join(base,name+'.scribner');
  const p = store.createProject(dir,name);
  const a = store.newNode('text',name);
  p.tree.find(n=>n.root==='draft').children=[a];
  store.saveProject(dir,p);
  store.writeDoc(dir,a.id,'docs',html);
  return dir;
}
const a = book('Fereastra','<p>— Eu cred că este o pasăre în curte.</p><p>— Și eu cred că este o pasăre în curte.</p>');
const b = book('Evidence','<p>This example shows the evidence for a change of 40%.</p>'.repeat(24));
const c = book('Empty','');
const denied = book('Forbidden','<p>Private</p>');
const mixed = book('Mixed','<p>— Eu cred că este o pasăre în curte.</p>'.repeat(22));
const project = store.loadProject(mixed);
const essay=store.newNode('text','Essay'), short=store.newNode('text','Short');
project.tree.find(n=>n.root==='draft').children.push(essay,short);
store.saveProject(mixed,project);
store.writeDoc(mixed,essay.id,'docs','<p>This example shows the evidence for a change of 40%.</p>'.repeat(21));
store.writeDoc(mixed,short.id,'docs','<p>This example shows the evidence for a change of 45%.</p><p>This example shows the evidence for a change of 45%.</p><p>Vântul culcă iarba pe dealurile din jur.</p>');
process.env.APPDATA=process.env.XDG_CONFIG_HOME=path.join(base,'config');
await preferences.save(mixed,{sentenceWords:17});
await assert.rejects(preferences.save(mixed,{sentenceWords:0}));
const client = new Client({name:'audit-test',version:'1'});
const call = (name,args) => client.callTool({name:'audit_'+name,arguments:args});
async function read(name,args={}) {
  const response = await call(name,args);
  assert(!response.isError,response.content[0].text);
  return response.structuredContent;
}
function snapshot() {
  return fs.readdirSync(base,{recursive:true}).map(f=>[f,fs.statSync(path.join(base,f)).isFile()?fs.readFileSync(path.join(base,f),'base64'):null]);
}
const before=snapshot();
try {
  await client.connect(new StdioClientTransport({command:process.execPath,env:{APPDATA:process.env.APPDATA,XDG_CONFIG_HOME:process.env.XDG_CONFIG_HOME},args:['mcp/server.mjs','--read-only','--project',a,'--project',b,'--project',c,'--project',mixed]}));
  assert.equal((await client.listTools()).tools.filter(t=>/^audit_(profiles|run|resolve|findings)$/.test(t.name)&&t.annotations.readOnlyHint).length,4);
  assert.equal((await read('profiles')).profiles.general,36);
  const ra=await read('run',{project:a}), rb=await read('run',{project:b});
  assert.deepEqual([ra.profile.genre,ra.profile.language,ra.profile.sentenceWords],['fiction','ro',42]);
  assert.deepEqual([rb.profile.genre,rb.profile.language,rb.profile.baseline,rb.profile.sentenceWords],['expository','en',32,26]);
  assert.deepEqual(ra.probes.map(x=>x.criterion),rb.probes.map(x=>x.criterion));
  const hits=(await read('findings',{project:b,reportId:rb.reportId})).findings;
  assert.equal(new Set(hits.map(x=>x.criterion)).size,5);
  assert.equal((await read('findings',{project:b,reportId:rb.reportId,offset:25})).findings.length,25);
  assert(hits.every(x=>x.state==='review'&&x.missing&&x.evidence&&x.version&&x.profile));
  assert((await call('findings',{project:a,reportId:rb.reportId})).isError);
  assert((await call('run',{project:denied})).isError);
  assert((await call('run',{project:a,options:{command:'invalid'}})).isError);
  const override=await read('resolve',{project:a,options:{genre:'general',sentenceWords:17}});
  assert.equal(override.profile.sentenceWords,17);
  assert.equal(override.profile.inferred.genre,'fiction');
  assert((await read('run',{project:c})).probes.every(x=>x.status==='not_applicable'));
  const rm=await read('run',{project:mixed});
  assert.deepEqual(rm.chapters.map(x=>x.source),['chapter','chapter','book']);
  assert.deepEqual(rm.chapters.slice(0,2).map(x=>x.profile.genre),['fiction','expository']);
  assert(rm.chapters.every(x=>x.profile.sentenceWords===17));
  assert.equal((await read('resolve',{project:mixed,options:{sentenceWords:41}})).profile.sentenceWords,41);
  assert.equal((await read('resolve',{project:mixed})).profile.sentenceWords,17);
  let offset=0, pairs=[];
  do {
    const page=await read('findings',{project:mixed,reportId:rm.reportId,offset});
    pairs.push(...page.findings.filter(x=>x.comparison));
    offset=page.next;
  } while(offset!==null);
  assert.equal(pairs.length,1);
  assert.equal(pairs[0].comparison.checkPolarityOrNumber,true);
  assert.deepEqual(pairs[0].comparison.added,['45']);
  assert.deepEqual(pairs[0].comparison.removed,['40']);
  assert.deepEqual(snapshot(),before);
  await preferences.save(mixed,{});
  assert.deepEqual((await read('resolve',{project:mixed})).saved,{});
  console.log('PASS mixed chapters, persistence, override precedence, reset, numeric contrast and unrelated passage');
  console.log('PASS stdio: fiction/ro 42, expository/en 32 -> 26, five probes, override, empty, isolation, unchanged files');
} finally {
  await client.close();
  fs.rmSync(base,{recursive:true,force:true});
}
