'use strict'; const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),crypto=require('crypto');const {_electron}=require('playwright');const store=require('../../lib/store.cjs');const root=process.cwd(),base=fs.mkdtempSync(path.join(require('os').tmpdir(),'atelier-package-')),profile=path.join(base,'profile'),appdata=path.join(base,'appdata'),dir=path.join(base,'Fixture.scribner');
fs.mkdirSync(profile);fs.mkdirSync(appdata);fs.writeFileSync(path.join(profile,'settings.json'),JSON.stringify({recent:[],language:'ro',reopenLastProject:false,autoUpdateCheck:false,checkUpdates:false,speechAutoInstall:false,aiEnabled:false}));
const book=store.createProject(dir,'Synthetic settings navigation','blank'),draft=book.tree.find(n=>n.root==='draft'),ch=store.newNode('text','1.1. Fixture');const other=store.newNode('text','2.1. Target');
draft.children=[ch,other];
store.writeDoc(dir,other.id,'docs','<p>Target idea</p>');
const fields=['Reader question','Closure proof','Revision','Sealed version','Editorial state'];
book.customFields=fields.map((title,i)=>({title,id:'field'+i,type:'text'}));
const sealKey='EC · Versiune sigilată',stateKey='EC · Stare editorială',routesKey='EC · Dovezi circuite';
const source='<h1>1.1. Fixture</h1><p>Synthetic body.</p>';
const digest=s=>crypto.createHash('sha256').update(s).digest('hex');
const marker=crypto.randomUUID();
const fieldsEC=[[sealKey,'kec-version'],[stateKey,'kec-state'],['EC · Semnale și decizii','kec-signals'],['EC · Legături demonstrate','kec-links'],[routesKey,'kec-circuits']];
const custom={[sealKey]:marker+' | '+digest(source),[stateKey]:'OBLIGATIE_DESCHISA: 1',[routesKey]:'A · B · SURSĂ DESCHISĂ · fixture'};
const proposal={fieldDefinitions:fieldsEC.map(([title,id])=>({title,id,type:'text',options:[],default:'',wraps:true})),patch:[{id:ch.id,custom}]};
let projected;
if(process.env.EC_OVERLAY_MODULE){
 const file=path.resolve(process.env.EC_OVERLAY_MODULE);
 assert.equal(digest(fs.readFileSync(file)),'9c478f2b879b1da973f1e7e1d6a79d4cd46ed109a3372d2493e8278c4e0c334a');
 projected=require(file).overlay(book,proposal);
 assert.deepEqual(projected.tree.find(n=>n.root==='draft').children[0].custom,custom);
} else {
 book.customFields.push(...proposal.fieldDefinitions);ch.custom=custom;projected=book;
}
store.saveProject(dir,projected);store.writeDoc(dir,ch.id,'docs','<h1>1.1. Fixture</h1><p>Synthetic body.</p>');
let app,checks=[];(async()=>{try{
 const env={...process.env,APPDATA:appdata,LOCALAPPDATA:appdata};delete env.PORTABLE_EXECUTABLE_DIR;delete env.ELECTRON_RUN_AS_NODE;delete env.PNEUMA_LIVE_KEY;
 app=await _electron.launch({executablePath:process.env.PNEUMA_SOURCE_TEST ? require('electron') : path.join(root,process.env.PNEUMA_TEST_BUILD || 'release','win-unpacked','Pneuma Sofer.exe'),args:[...(process.env.PNEUMA_SOURCE_TEST ? [root] : []),'--user-data-dir='+profile],cwd:root,env,timeout:60000});
 const page=await app.firstWindow({timeout:30000});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const safe=await app.evaluate(({app,BrowserWindow})=>({profile:app.getPath('userData'),appdata:app.getPath('appData'),windows:BrowserWindow.getAllWindows().map(w=>({visible:w.isVisible(),focused:w.isFocused()}))}));
 assert.equal(path.resolve(safe.profile),path.resolve(profile));page.setDefaultTimeout(10000);
 await app.evaluate(({dialog},dir)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[dir]});},dir);
 await page.getByRole('button',{name:/deschide un proiect pneuma/i}).click({timeout:15000});
 await page.getByText('1.1. Fixture',{exact:true}).first().waitFor({timeout:15000});
 await page.getByText('1.1. Fixture',{exact:true}).first().click();
 const inspector=page.locator('aside.inspector'),tabs=inspector.getByRole('tab');
 await tabs.nth(0).click();
 await inspector.locator('summary').filter({hasText:/Sinopsis proiect/i}).click();
 if(process.env.EC_OVERLAY_MODULE)checks.push('pinned EC overlay applied');
 const panel=inspector.locator('.editorial-exchange');
 const started=Date.now();
 const prior=await panel.locator('small').first().innerText();
 const originalState=await panel.locator('small').first().getAttribute('data-render-state');
 if(originalState==='ACK_VISIBLE_NATIVE')
   await page.waitForFunction(old=>document.querySelector('.editorial-exchange small')?.innerText!==old,prior,{timeout:45000});
 await panel.locator('[data-render-state="ACK_VISIBLE_NATIVE"]').waitFor({timeout:55000});
 assert(Date.now()-started<60000);checks.push('visible ACK in '+(Date.now()-started)+'ms');
 const details=inspector.locator('.ec-inspector-banner details');
 assert.equal(await details.evaluate(d=>d.open),false);
 await details.locator('summary').click();
 assert(await details.locator('code').first().isVisible());
 assert(await inspector.locator('.ec-inspector-banner').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
 await details.locator('summary').click();
 checks.push('compact audit panel and expandable verification details');
 const initial=store.readDoc(dir,ch.id);
 const status=()=>page.evaluate(({dir,id})=>window.api.editorialStatus(dir,id),{dir,id:ch.id});
 const proof=await status();
 assert.equal(proof.status,'SEALED_MATCH');assert.equal(proof.seal.runId,marker);
 assert.equal(proof.seal.counts.OBLIGATIE_DESCHISA,1);assert.equal(proof.seal.sourceOpen,1);
 assert.equal(proof.rendererAck?.diskSha,digest(initial));
 checks.push('EC seal, open circuit and independent renderer ACK');

 await panel.locator('summary').click();
 await panel.locator('[name=scope]').selectOption('idea');
 for(const [name,value] of Object.entries({from:'1',to:'1',author:'Tester',reference:'Reference',feedback:'Shared premise'}))
   await panel.locator('[name='+name+']').fill(value);
 await panel.locator('[type=submit]').click();
 await panel.locator('article').first().waitFor();
 const exchange=require('../../lib/editorialExchange.cjs').exchange;
 const row=exchange(dir)[0];
 assert.equal(row.state,'OPEN');
 const reply={op:crypto.randomUUID(),id:row.id,author:'Fixture reviewer',scope:'idea',expected:1,
   text:'Check premise',signal:'REVISE',reference:row.reference,refs:row.refs.map(({doc,paragraph,digest})=>({doc,paragraph,digest}))};
 const {Client}=await import('@modelcontextprotocol/sdk/client/index.js');
 const {StdioClientTransport}=await import('@modelcontextprotocol/sdk/client/stdio.js');
 for (const mode of ['read','edit']) {
   const agent='custom-exchange-test';
   const entry=await page.evaluate(async ({dir,agent,mode})=>
     (await window.api.liveControl(dir,{action:'copy',agent,mode,share:false})).entry,{dir,agent,mode});
   const client=new Client({name:'synthetic-review',version:'1'});
   try {
     await client.connect(new StdioClientTransport({...entry,stderr:'ignore'}));
     const call=(name,args={})=>client.callTool({name,arguments:args});
     const {editorialCore}=await import('../../mcp/editorialCore.mjs');
     const consumer=editorialCore(client);
     const observation=(await consumer.list())[0];
     assert.equal(observation.state,'OPEN');
     assert.throws(()=>consumer.prepare({...observation,state:'STALE'},reply),/STALE_ANCHOR/);
     const listed=await call('editorial_list');
     assert.equal(listed.structuredContent?.items[0].id,row.id);
     const ack=await call('get_rendered_revision',{id:ch.id});
     assert.equal(ack.structuredContent?.acknowledged,true);
     let result;
     if (mode==='read') result=await call('editorial_feedback',{change:reply});
     else {
       const changes=[reply,{...reply,op:crypto.randomUUID(),text:'Competing revision'}].map(r=>consumer.prepare(observation,r));
       const pair=await Promise.allSettled(changes.map(consumer.submit));
       assert.equal(pair.filter(r=>r.status==='rejected').length,1);
       assert.equal(pair.find(r=>r.status==='rejected').reason.message,'VERSION_CONFLICT');
       const winner=pair.findIndex(r=>r.status==='fulfilled');
       Object.assign(reply,changes[winner]);
       const confirmed=await consumer.submit(changes[winner]);
       assert.equal(confirmed.current.text,reply.text);
       assert.equal(confirmed.current.history.length,1);
       assert.equal(confirmed.superseded,false);
       result={structuredContent:confirmed.receipt};
       checks.push('one simultaneous MCP reply accepted, one rejected, internal VERSION_CONFLICT verified');
     }
     if(mode==='read'){
       assert(result.isError);assert.equal(exchange(dir)[0].version,1);
     }else{
       assert.equal(result.structuredContent?.version,2);
       assert.equal((await call('editorial_feedback',{change:reply})).structuredContent?.version,2);
       assert((await call('editorial_feedback',{change:{...reply,op:crypto.randomUUID()}})).isError);
       assert.equal(exchange(dir)[0].history[0].text,'Shared premise');
     }
   } finally {
     await client.close();
     await page.evaluate(({dir,agent})=>window.api.liveControl(dir,{action:'disconnect',agent}),{dir,agent});
   }
 }
 checks.push('Live MCP read refusal, ACK, edit, retry and stale CAS');
 await panel.getByText(reply.text,{exact:true}).waitFor({timeout:26000});
 assert.equal(store.readDoc(dir,ch.id),initial);
 checks.push('Inspector to sidecar to reviewer fixture and back with unchanged body');
 await panel.locator('summary').click();

 assert.equal((await status()).status,'SEALED_MATCH');
 const before=fs.readFileSync(path.join(dir,'editorial-feedback.v1.json'),'utf8');
 const editor=page.locator('.ProseMirror[contenteditable="true"]:visible').first();
 await editor.click(); await page.keyboard.press('End'); await page.keyboard.insertText(' FixtureEdit');
 await page.waitForFunction(()=>document.querySelector('.editorial-exchange small')?.dataset.renderState!=='ACK_VISIBLE_NATIVE',null,{timeout:3500});
 checks.push('typing invalidated display confirmation');
 const until=Date.now()+55000;
 let next;
 do {
   await page.waitForTimeout(750);next=await status();
 } while(Date.now()<until && !(next?.rendererAck && next.savedSha!==digest(initial)));
 assert.equal(next.status,'SAVED_AUDIT_PENDING');
 assert.equal(next.rendererAck?.diskSha,next.savedSha);
 assert.equal(next.seal.bodySha,digest(initial));
 assert(store.readDoc(dir,ch.id).includes('FixtureEdit'));
 assert.equal(exchange(dir)[0].state,'STALE');
 assert.equal(fs.readFileSync(path.join(dir,'editorial-feedback.v1.json'),'utf8'),before);
 checks.push('new saved + visible revision, old seal preserved, changed anchor stale, no feedback rewrite');
 assert.equal(errors.length,0,errors.join('\n'));console.log(JSON.stringify({checks,errors: errors.length,syntheticOnly:true,isolated:true}));fs.writeFileSync(path.join(base,'proof.json'),JSON.stringify({checks,errors:errors.length,syntheticOnly:true,isolated:true},null,2),{flag:'wx'});
 }finally{if(app)await app.close().catch(()=>{})}})().catch(e=>{console.error(e.stack);console.error(JSON.stringify({checks}));process.exitCode=1});
