/** Packaged Windows smoke. No client configuration outside the temporary home. */
const path=require('node:path'),fs=require('node:fs'),os=require('node:os'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const root=process.env.PNEUMA_TEST_ROOT;
if(!root||process.platform!=='win32')throw Error('Set PNEUMA_TEST_ROOT to a packaged Windows application');
const exe=path.join(root,'Pneuma Sofer.exe'),pkg=path.join(root,'resources','app');
const store=require(path.join(pkg,'lib/store.cjs'));
const base=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'pneuma-native-')));
const profile=path.join(base,'profile'),dir=path.join(base,'Demo.scribner'),home=path.join(base,'.codex');
const p=store.createProject(dir,'Native fixture','blank'),doc=store.newNode('text','First fixture document');
const draft=p.tree.find(n=>n.root==='draft');
draft.children=[doc];
const original='<p>Original fixture body.</p>';
store.writeDoc(dir,doc.id,'docs',original);
for(let i=0;i<320;i++){
 const n=store.newNode('text','Fixture '+i);draft.children.push(n);
 fs.writeFileSync(path.join(dir,'docs',n.id+'.html'),'<p>Chapter '+i+'. '+'Synthetic narrative. '.repeat(685)+'</p>');
 if(i<278)fs.writeFileSync(path.join(dir,'notes',n.id+'.html'),'<p>'+'Synthetic note. '.repeat(181)+'</p>');
}
store.saveProject(dir,p);
fs.mkdirSync(profile);fs.mkdirSync(home);
fs.writeFileSync(path.join(profile,'settings.json'),JSON.stringify({recent:[],language:'ro',aiEnabled:true,aiProvider:'ollama',reopenLastProject:false,checkUpdates:false,speechAutoInstall:false,dtedAutoUpdate:false,backupOnClose:false,autosaveSec:1}));
let app,client;
const env={...process.env,USERPROFILE:base,HOME:base,CODEX_HOME:home,APPDATA:path.join(base,'AppData','Roaming'),LOCALAPPDATA:path.join(base,'AppData','Local')};
for(const d of [env.APPDATA,env.LOCALAPPDATA])fs.mkdirSync(d,{recursive:true});
assert.deepEqual(execFileSync('powershell.exe',['-NoProfile','-Command',"[Environment]::GetFolderPath('ApplicationData');[Environment]::GetFolderPath('LocalApplicationData')"],{env,encoding:'utf8',windowsHide:true}).trim().split(/\r?\n/),[env.APPDATA,env.LOCALAPPDATA]);
if(process.env.PNEUMA_TEST_MISSING_ROAMING==='1'){
 assert(fs.existsSync(path.join(pkg,'electron','profileRoot.cjs')));
 fs.rmdirSync(env.APPDATA);
}
delete env.ELECTRON_RUN_AS_NODE;
delete env.PORTABLE_EXECUTABLE_DIR;
const pause=t=>new Promise(r=>setTimeout(r,t));
async function until(fn){for(let i=0;i<100;i++){if(await fn())return;await pause(80);}throw Error('Fixture timed out: '+fn.toString().slice(0,100));}
(async()=>{
 const start=Date.now();
 app=await require('playwright')._electron.launch({executablePath:exe,args:['--user-data-dir='+profile,'--disable-background-networking'],env,timeout:30000});
 const paths=await app.evaluate(({app})=>[app.getPath('userData'),process.getBuiltinModule('os').homedir(),app.getVersion()]);
 console.log('version',paths[2]);assert.equal(paths[0],profile);assert.equal(paths[1],base);
 const page=await app.firstWindow();page.setDefaultTimeout(10000);
 await app.evaluate(({dialog,BrowserWindow},dir)=>{
   dialog.showOpenDialog=async()=>({canceled:false,filePaths:[dir]});
   const set=BrowserWindow.prototype.setMenu;
   BrowserWindow.prototype.setMenu=function(menu){global.nativeMenu=menu;return set.call(this,menu);};
   global.tick=0;
   let last=Date.now();setInterval(()=>{let now=Date.now();global.tick=Math.max(global.tick,now-last);last=now;},25).unref();
 },dir);
 async function invoke(cmd){
   await until(()=>app.evaluate(({BrowserWindow},cmd)=>{
     function find(items){for(const i of items||[]){if((i.id===cmd||i.id?.startsWith(`scoped:${cmd}:`))&&i.enabled)return i;const other=find(i.submenu?.items);if(other)return other;}}
     const item=find(global.nativeMenu?.items);
     if(!item)return false;
     item.click(item,BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('index.html')),{});
     return true;
   },cmd));
 }
 const open=page.getByRole('button',{name:/Deschide un proiect|Open a project/i}).first();
 const editor=page.locator('.prose .ProseMirror').first();
 await open.waitFor();
 console.log('startup to Home ms',Date.now()-start);
 const roaming=await app.evaluate(({app})=>app.getPath('appData'));
 assert.equal(roaming,env.APPDATA);
 const locks=require(path.join(pkg,'lib/projectInstanceLock.cjs'));
 const lockRoot=path.join(roaming,'Pneuma Sofer','project-locks');
 const previous=locks.createProjectInstanceLock({root:lockRoot,pid:process.pid,version:'1.5.1',execPath:exe});
 assert(previous.claim(dir).ok);
 await open.click();
 await until(()=>page.getByText(/deja deschis de altă instanță/).count());
 assert.equal(previous.ownerOf(dir).pid,process.pid);
 const dead=Number(execFileSync(process.execPath,['-p','process.pid'],{encoding:'utf8',windowsHide:true}));
 assert(!locks.processAlive(dead));
 fs.writeFileSync(previous.fileFor(dir),JSON.stringify({...previous.ownerOf(dir),pid:dead}));
 const t=Date.now();
 await app.evaluate(({ipcMain})=>{
   global.times={};
   for(const [name,fn] of ipcMain._invokeHandlers){
     ipcMain._invokeHandlers.set(name,async(...args)=>{
       const start=performance.now();
       try{return await fn(...args);}finally{global.times[name==='doc:read'?name+':'+(args[3]||'docs'):name]=Math.round(performance.now()-start);}
     });
   }
 });
 await open.click();
 await editor.getByText('Original fixture body.',{exact:true}).waitFor();
 assert.equal(previous.ownerOf(dir).pid,await app.evaluate(()=>process.pid));
 console.log('PASS active instance protected, stale lock recovered. Open ms',Date.now()-t);
 const modal=page.locator('.modal .live-settings');
 async function settings(){await invoke('mcpConnect');await modal.waitFor();}
 const button=name=>modal.getByRole('button',{name,exact:true});
 const close=()=>page.locator('.modal .actions button').last().click();
 await pause(500);
 console.log('open IPC ms (last per channel)',await app.evaluate(()=>global.times));
 const mcpStart=Date.now();
 await settings();
 await modal.locator('select').first().selectOption('codex');
 await modal.locator('select').last().selectOption('propose');
 await button('Activează și configurează clientul').click();
 await until(()=>fs.existsSync(path.join(home,'config.toml')));
 const entry=JSON.parse(execFileSync('codex.exe',['mcp','get','pneuma','--json'],{encoding:'utf8',env,cwd:base})).transport;
 assert.equal(entry.command,exe);assert.equal(entry.args[0],path.join(pkg,'mcp','live.mjs'));
 const {Client}=await import('@modelcontextprotocol/sdk/client/index.js');
 const {StdioClientTransport}=await import('@modelcontextprotocol/sdk/client/stdio.js');
 client=new Client({name:'fixture',version:'1'});
 await client.connect(new StdioClientTransport({command:entry.command,args:entry.args,env:entry.env,stderr:'pipe'}));
 console.log('MCP configuration and handshake ms',Date.now()-mcpStart,'tools',(await client.listTools()).tools.length);
 async function call(name,args={},deny=false){
   const r=await client.callTool({name,arguments:args});
   if(deny){assert(r.isError,name);return;}
   assert(!r.isError,name+' '+r.content[0]?.text.slice(0,120));
   return r.structuredContent;
 }
 assert.equal((await call('get_active_project')).title,p.title);
 assert.equal((await call('get_active_document')).id,doc.id);
 await call('get_selection',{},true);
 await close();
 const preview=async(old_fragment,new_fragment)=>({proposal:(await call('preview_exact_passage',{id:doc.id,expected_sha256:(await call('read_document',{id:doc.id})).sha256,old_fragment,new_fragment})).proposal});
 const submit=r=>call('apply_exact_passage',r);
 const stale=await preview('Original','Stale');
 const rejected=await preview('Original','Rejected');
 assert.equal((await call('proposal_status',rejected)).status,'preview');
 assert.equal(store.readDoc(dir,doc.id),original);
 assert.equal((await submit(rejected)).status,'pending');
 await page.locator('.live-review article button').last().click();
 await until(async()=> (await call('proposal_status',rejected)).status==='rejected');
 assert.equal(store.readDoc(dir,doc.id),original);
 const apply=async(before,after)=>{
   const plan=await preview(before,after);await submit(plan);
   assert(store.readDoc(dir,doc.id).includes(before));
   await page.locator('.live-review article button').first().click();
   await until(async()=> (await call('proposal_status',plan)).status==='visible');
   assert((await editor.innerText()).includes(after));assert(store.readDoc(dir,doc.id).includes(after));
 };
 const stamp=await page.evaluate(()=>performance.timeOrigin);
 await apply('Original','Accepted');
 assert.equal(store.listSnapshots(dir,doc.id)[0].html,original);
 await call('apply_exact_passage',stale,true);
 await apply('Accepted','Original');
 assert.equal(store.readDoc(dir,doc.id),original);
 assert.equal(await page.evaluate(()=>performance.timeOrigin),stamp);
 const id=draft.children[1].id;
 const plan=await call('preview_exact_passage',{id,expected_sha256:(await call('read_document',{id})).sha256,old_fragment:'Chapter 0',new_fragment:'Changed chapter'});
 const hidden={proposal:plan.proposal};
 await submit(hidden);
 await page.locator('.live-review article button').first().click();
 await until(async()=> (await call('proposal_status',hidden)).status==='saved');
 assert(store.readDoc(dir,id).includes('Changed chapter'));
 assert.equal((await call('get_active_document')).id,doc.id);
 console.log('PASS saved offscreen, visible on active document');
 await page.locator('.live-review > button').first().click();
 await until(async()=> (await call('get_editor_state')).paused);
 await assert.rejects(preview('Original','Suspended'));
 await page.locator('.live-review > button').first().click();
 await settings();
 await button('Deconectează').click();
 await button('Activează').waitFor();
 await call('get_active_project',{},true);
 await button('Activează').click();
 await button('Deconectează').waitFor();
 await close();
 assert.equal((await call('get_active_project')).title,p.title);
 console.log('PASS native menu > Codex > proposals, preview, reject, accept, stale, snapshot, revert, pause, revoke and reconnect');
 const sw=Date.now();
 await page.getByText('Fixture 0',{exact:true}).first().click();
 await until(async()=> (await editor.innerText()).includes('Synthetic narrative'));
 console.log('switch ms',Date.now()-sw);
 await page.getByText('First fixture document',{exact:true}).first().click();
 await editor.getByText('Original fixture body.',{exact:true}).waitFor();
 await editor.click();await page.keyboard.press('Control+Home');await page.keyboard.press('Control+Shift+ArrowRight');
 await until(async()=> (await page.evaluate(()=>getSelection().toString())).trim()==='Original');
 const y=await editor.evaluate(e=>e.getBoundingClientRect().top);
 await pause(350);
 assert(Math.abs(y-await editor.evaluate(e=>e.getBoundingClientRect().top))<3);
 await page.keyboard.press('Control+End');await page.keyboard.type(' LOCAL');
 await until(()=>store.readDoc(dir,doc.id).includes('LOCAL'));
 console.log('PASS selection and autosave. Max main tick ms',await app.evaluate(()=>global.tick));
 await invoke('closeProject');
 await pause(400);
 if(!await open.isVisible()){
 console.log('close prompt',await page.locator('.modal button').allInnerTexts());
 await page.getByRole('button',{name:/^Salvează$|^Save$/}).last().click();
 }
 await open.waitFor();
 await call('get_active_project',{},true);
 const again=Date.now();
 await open.click();await editor.getByText(/Original fixture body. LOCAL/).waitFor();
 console.log('reopen ms',Date.now()-again);
 await call('get_active_project',{},true);
 console.log('separate IPC measurements ms',await page.evaluate(async({dir,id})=>{
   const times={};
   for(const kind of ['docs','notes']){
     const t=performance.now();
     const text=await window.api.readDoc(dir,id,kind);
     if(!text.includes('Synthetic'))throw Error(kind);
     times[kind]=Math.round(performance.now()-t);
   }
   const t=performance.now();
   await window.api.adaptiveAudit(dir,'resolve',{});
   times.audit=Math.round(performance.now()-t);
   return times;
 },{dir,id}));
 console.log('PASS session revoked on Close Project and remains revoked on reopen');
 const second=path.join(base,'Other.scribner');
 const other=store.createProject(second,'Other fixture','blank');
 const node=store.newNode('text','Other document');
 const group=store.newNode('folder','Read group');
 group.children=Array.from({length:4},(_,i)=>store.newNode('text','Section '+i));
 group.children.forEach((n,i)=>store.writeDoc(second,n.id,'docs','<p>Marker '+i+'</p>'));
 other.tree.find(n=>n.root==='draft').children=[node,group];
 store.writeDoc(second,node.id,'docs','<p>Second project fixture</p>');
 store.saveProject(second,other);
 for(const [target,body] of [[second,'Second project fixture'],[dir,'Original fixture body. LOCAL']]){
   await app.evaluate(({dialog},target)=>{
     dialog.showOpenDialog=async()=>({canceled:false,filePaths:[target]});
     global.tick=0;
   },target);
   const started=Date.now();
   await invoke('fileOpenProject');
   await editor.getByText(body,{exact:true}).waitFor();
   if(target===second){
     await page.locator('.binder').getByText('Read group',{exact:true}).first().click();
     const sections=page.locator('.scriv-section .ProseMirror');
     await until(async()=>await sections.count()===4);
     assert.deepEqual(await sections.allInnerTexts(),['Marker 0','Marker 1','Marker 2','Marker 3']);
     assert(group.children.every((n,i)=>store.readDoc(second,n.id)==='<p>Marker '+i+'</p>'));
     await page.locator('.binder').getByText('Other document',{exact:true}).first().click();
     await editor.getByText(body,{exact:true}).waitFor();
     console.log('PASS cold folder, all four texts visible before individual navigation');
   }
   console.log('File > Open project ms',Date.now()-started,'main tick',await app.evaluate(()=>global.tick));
   await call('get_active_project',{},true);
 }
})().catch(err=>{console.error(err);process.exitCode=1;}).finally(async()=>{
 await client?.close();
 if(app){const child=app.process();const timer=setTimeout(()=>child.kill(),4000);
 await app.evaluate(({app})=>{setTimeout(()=>app.exit(0),100)}).catch(()=>{});
 await app.close().catch(()=>{});clearTimeout(timer);}
});
