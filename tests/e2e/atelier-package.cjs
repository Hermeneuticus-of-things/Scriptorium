'use strict'; const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),crypto=require('crypto');const {_electron}=require('playwright');const store=require('../../lib/store.cjs');const root=process.cwd(),base=fs.mkdtempSync(path.join(require('os').tmpdir(),'atelier-package-')),profile=path.join(base,'profile'),appdata=path.join(base,'appdata'),dir=path.join(base,'Fixture.scribner');
fs.mkdirSync(profile);fs.mkdirSync(appdata);fs.writeFileSync(path.join(profile,'settings.json'),JSON.stringify({recent:[],language:'ro',reopenLastProject:false,autoUpdateCheck:false,checkUpdates:false,speechAutoInstall:false,aiEnabled:false}));
const book=store.createProject(dir,'Synthetic settings navigation','blank'),draft=book.tree.find(n=>n.root==='draft'),ch=store.newNode('text','1.1. Fixture');const other=store.newNode('text','2.1. Target');
draft.children=[ch,other];
store.writeDoc(dir,other.id,'docs','<p>Target idea</p>');
const fields=['Reader question','Closure proof','Revision','Sealed version','Editorial state'];
book.customFields=fields.map((title,i)=>({title,id:'field'+i,type:'text'}));
store.saveProject(dir,book);store.writeDoc(dir,ch.id,'docs','<h1>1.1. Fixture</h1><p>Synthetic body.</p>');
if(process.env.PNEUMA_SNAPSHOT_CHECK==='1')store.addSnapshot(dir,ch.id,{name:'Earlier',date:new Date().toISOString(),html:'<p>Earlier text.</p>'});
let app,checks=[];(async()=>{try{
 const env={...process.env,APPDATA:appdata,LOCALAPPDATA:appdata};delete env.PORTABLE_EXECUTABLE_DIR;delete env.ELECTRON_RUN_AS_NODE;delete env.PNEUMA_LIVE_KEY;
 app=await _electron.launch({executablePath:process.env.PNEUMA_TEST_EXE || path.join(root,process.env.PNEUMA_TEST_BUILD || 'release','win-unpacked','Pneuma Sofer.exe'),args:['--user-data-dir='+profile],cwd:root,env,timeout:60000});
 const page=await app.firstWindow({timeout:30000});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const safe=await app.evaluate(({app,BrowserWindow})=>({profile:app.getPath('userData'),appdata:app.getPath('appData'),windows:BrowserWindow.getAllWindows().map(w=>({visible:w.isVisible(),focused:w.isFocused()}))}));
 assert.equal(path.resolve(safe.profile),path.resolve(profile));page.setDefaultTimeout(10000);
 // Electron on Windows installs a per-window menu. Observe the actual menu without replacing its actions.
 await app.evaluate(({BrowserWindow})=>{
   const w=BrowserWindow.getAllWindows()[0],set=w.setMenu;
   w.setMenu=function(menu){global.fixtureMenu=menu;return set.call(this,menu)};
 });
 await app.evaluate(({dialog},dir)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[dir]});},dir);
 await page.getByRole('button',{name:/deschide un proiect pneuma/i}).click({timeout:15000});
 await page.locator('.prose .ProseMirror').first().waitFor({timeout:15000});
 const clickHelp=async label=>{
   const deadline=Date.now()+10000;
   while(Date.now()<deadline){
     if(await app.evaluate(({BrowserWindow},name)=>{
       const help=global.fixtureMenu?.items.find(i=>i.label==='Ajutor');
       const item=help?.submenu.items.find(i=>i.label===name);
       if(!item?.enabled)return false;
       item.click(item,BrowserWindow.getAllWindows()[0],{});
       return true;
     },label))return;
     await page.waitForTimeout(100);
   }
   throw Error('Missing Help item: '+label);
 };
 const openSettings=()=>clickHelp('Setări…');
 await clickHelp('Comenzi…');
 await page.locator('.settings-dialog .setting-search input').first().waitFor();
 assert.equal(await page.locator('.tb-btn').filter({hasText:/Comenzi|Setări/}).count(),0);
 await page.locator('.settings-dialog > button').last().click();
 checks.push('Help > Commands and clear toolbar');
 await app.evaluate(({BrowserWindow})=>{
   const item=global.fixtureMenu.items.at(-1);
   if(!item.label.includes('Caută'))throw Error('Missing program search');
   item.click(item,BrowserWindow.getAllWindows()[0],{});
 });
 const finder=page.locator('.help-finder');
 await finder.locator('input').fill('cum creez o carte noua');
 await finder.getByRole('option').filter({hasText:/Creează o carte nouă/}).first().click();
 await finder.locator('.program-answer').getByText(/Pe ecranul de start/).waitFor();
 await finder.locator('input').fill('setari');
 await finder.getByText('Setări…',{exact:true}).first().click();
 await page.locator('.settings-dialog > button').last().click();
 checks.push('Program search and help article');
 if(process.env.PNEUMA_SNAPSHOT_CHECK==='1')await require('./snapshot-contrast.cjs')(page);
 const projectBefore=crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,'project.json'))).digest('hex');
 await openSettings();await page.getByRole('heading',{name:'Setări aplicație'}).waitFor();await page.getByRole('heading',{name:'Setări proiect'}).waitFor();checks.push('two settings scopes');
 const input=page.locator('.setting-search input').first();await input.fill('permisiuni mcp');await page.getByRole('button',{name:/Permisiuni MCP/}).first().click();
 await page.locator('[data-setting-id="mcp.permissions"].setting-search-target').waitFor({timeout:8000});
 assert.equal(await page.locator('[data-setting-id="mcp.permissions"]').inputValue(),'propose');
 assert.equal(await page.locator('[data-setting-id="mcp.share"] input').isChecked(),false);
 checks.push('MCP exact target visible with AI disabled, permission and share unchanged');
 await page.getByRole('button',{name:/Anuleaz/i}).first().click();await openSettings();await page.locator('.setting-search input').first().fill('salvare automata');await page.getByRole('button',{name:/salvare automata|salveaza automat|salvare automat/i}).first().click();
 await page.locator('[data-setting-id="autosaveSec"].setting-search-target').waitFor({timeout:8000});checks.push('app exact autosave control');
 await page.getByRole('button',{name:/Anuleaz/i}).first().click();await openSettings();await page.locator('.setting-search input').first().fill('isbn');await page.getByRole('button',{name:/ISBN/}).first().click();await page.locator('[data-setting-id="d.isbn"].setting-search-target').waitFor({timeout:8000});checks.push('project exact ISBN control');
 assert.equal(await page.locator('[data-setting-id="d.isbn"]').inputValue(),'');
 assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,'project.json'))).digest('hex'),projectBefore);checks.push('project file unchanged');
 await page.keyboard.press('Escape');
 await page.locator('.ps-dialog').waitFor({state:'hidden'});
 await page.getByText('1.1. Fixture',{exact:true}).first().click();
 const inspector=page.locator('aside.inspector'),tabs=inspector.getByRole('tab');
 await tabs.nth(0).click();
 await inspector.locator('summary').filter({hasText:/Sinopsis proiect/i}).click();
 const panel=inspector.locator('.editorial-exchange');
 const started=Date.now();
 const prior=await panel.locator('small').first().innerText();
 const originalState=await panel.locator('small').first().getAttribute('data-render-state');
 if(originalState==='ACK_VISIBLE_NATIVE')
   await page.waitForFunction(old=>document.querySelector('.editorial-exchange small')?.innerText!==old,prior,{timeout:45000});
 await panel.locator('[data-render-state="ACK_VISIBLE_NATIVE"]').waitFor({timeout:55000});
 checks.push('visible ACK in '+(Date.now()-started)+'ms');
 const initial=store.readDoc(dir,ch.id);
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
     const listed=await call('editorial_list');
     assert.equal(listed.structuredContent?.items[0].id,row.id);
     const ack=await call('get_rendered_revision',{id:ch.id});
     assert.equal(ack.structuredContent?.acknowledged,true);
     const result=await call('editorial_feedback',{change:reply});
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
 await panel.getByText('Check premise',{exact:true}).waitFor({timeout:26000});
 assert.equal(store.readDoc(dir,ch.id),initial);
 checks.push('Inspector to sidecar to reviewer fixture and back with unchanged body');
 await panel.locator('summary').click();
 const areas=inspector.locator('details.insp-section textarea');
 const saved=()=>JSON.parse(fs.readFileSync(path.join(dir,'project.json'),'utf8'));
 const leaf=()=>saved().tree.find(n=>n.root==='draft').children[0];
 for(const i of [0,1]){
   await areas.nth(i).fill('Summary '+i); await areas.nth(i).blur();
   await app.evaluate(({dialog},file)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]})},path.join(root,'build','icon.png'));
   await inspector.locator('.synopsis-image').nth(i).locator('button').first().click();
   await inspector.locator('.synopsis-image').nth(i).locator('img').waitFor();
 }
 assert.equal(leaf().synopsis,'Summary 0');assert.equal(saved().synopsis,'Summary 1');
 assert(leaf().synopsisImage && saved().synopsisImage);
 checks.push('document and project summaries and imported images');
 await tabs.nth(2).click();
 const closed=inspector.locator('details:not([open]) > summary');while(await closed.count())await closed.first().click();
 for(const field of fields){const control=inspector.getByLabel(field,{exact:true});await control.fill('Example '+field);await control.blur();}
 await page.waitForTimeout(800);
 for(const field of fields)assert.equal(leaf().custom[field],'Example '+field);
 checks.push('five native custom fields');
 assert.equal(errors.length,0,errors.join('\n'));console.log(JSON.stringify({checks,errors: errors.length,syntheticOnly:true,isolated:true}));fs.writeFileSync(path.join(base,'proof.json'),JSON.stringify({checks,errors:errors.length,syntheticOnly:true,isolated:true},null,2),{flag:'wx'});
 }finally{if(app)await app.close().catch(()=>{})}})().catch(e=>{console.error(e.stack);console.error(JSON.stringify({checks,base}));process.exitCode=1});
