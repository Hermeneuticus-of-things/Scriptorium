// Real Electron: user rename, MCP rename/watch reload, viewport anchoring,
// and Compile table of contents against a temporary project/profile only.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const { _electron }=require('playwright');
const store=require('../../lib/store.cjs');
const compile=require('../../lib/compile.cjs');
const root=path.resolve(__dirname,'../..');
const base=fs.mkdtempSync(path.join(os.tmpdir(),'pneuma-title-e2e-'));
const profile=path.join(base,'profile'),dir=path.join(base,'Fixture.scribner');
fs.mkdirSync(profile);fs.writeFileSync(path.join(profile,'settings.json'),JSON.stringify({recent:[],language:'ro',reopenLastProject:false,checkUpdates:false,speechAutoInstall:false,dtedAutoUpdate:false}));
const pr=store.createProject(dir,'Book test','blank');
const chap=store.newNode('text','Antet vechi');
pr.tree.find(n=>n.root==='draft').children=[chap];
store.saveProject(dir,pr);
const paras=Array.from({length:85},(_,i)=>'<p>Marcaj-'+i+' Punct de lectură. '+('Text de probă pentru rânduri și poziție. '.repeat(5))+'</p>').join('');
const innerHeading='<h1>Un subtitlu de corp independent</h1>';
const oldHtml='<h1>Antet vechi</h1>'+innerHeading+paras;
store.writeDoc(dir,chap.id,'docs',oldHtml);
const first='Titlu actualizat din arbore',second='Titlu canonic actualizat de MCP și suficient de lung ca să pună la încercare păstrarea locului în care se citește în document';
const latest=()=>store.findNode(store.loadProject(dir).tree,chap.id);
const updateExternally=async title=>{
 const [{Client},{StdioClientTransport}]=await Promise.all([import('@modelcontextprotocol/sdk/client/index.js'),import('@modelcontextprotocol/sdk/client/stdio.js')]);
 const c=new Client({name:'title-e2e',version:'1'});
 await c.connect(new StdioClientTransport({command:process.execPath,args:[path.join(root,'mcp','server.mjs'),'--project',dir],stderr:'pipe'}));
 try{const r=await c.callTool({name:'set_metadata',arguments:{project:dir,id:chap.id,title}});assert(!r.isError,JSON.stringify(r.content));}
 finally{await c.close();}
};
async function anchor(p){
 return p.evaluate(()=>{const el=[...document.querySelectorAll('.pane .ProseMirror p')].find(x=>x.textContent.startsWith('Marcaj-35 ')), pane=el?.closest('.pane');if(!el||!pane)return null;
  const r=el.getBoundingClientRect(),b=pane.getBoundingClientRect(),s=window.getSelection();
  return {top:r.top-b.top,scroll:pane.scrollTop,caretInAnchor:s?.anchorNode===el.firstChild,caret:s?.anchorOffset,focus:document.activeElement?.className??''};
 });
}
(async()=>{
 let app;
 try{
  const env = {...process.env}; delete env.PORTABLE_EXECUTABLE_DIR; delete env.ELECTRON_RUN_AS_NODE;
  app=await _electron.launch({executablePath:process.env.PNEUMA_ELECTRON_BIN||require('electron'),args:['.','--user-data-dir='+profile],cwd:root,env,timeout:60000});
  const p=await app.firstWindow({timeout:30000});
  const selectedProfile=await app.evaluate(({app})=>app.getPath('userData'));
  assert.equal(path.resolve(selectedProfile),path.resolve(profile),'Unsafe test profile');
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await app.evaluate(({dialog},dir)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[dir]});},dir);
  await p.getByRole('button',{name:/deschide un proiect pneuma/i}).click({timeout:15000});
  const row=p.locator('.binder [data-node-id="'+chap.id+'"]');
  await row.waitFor({timeout:15000});
  await row.click();
  const shown=()=>p.locator('.pane .doc-title').first();
  const body=p.locator('.pane .ProseMirror').first();
  await shown().filter({hasText:'Antet vechi'}).waitFor();
  assert.equal(await body.getByText('Antet vechi',{exact:true}).count(),0,'Legacy title still appears twice');
  assert.equal(await body.locator('h1').getByText('Un subtitlu de corp independent',{exact:true}).count(),1);
  await p.locator('.binder button[data-command-id=rename]').click();
  const edit=row.locator('input').first();
  await edit.fill(first);await edit.press('Enter');
  await shown().filter({hasText:first}).waitFor();
  await p.waitForTimeout(1100);
  assert.equal(latest().title,first);
  assert.equal(store.readDoc(dir,chap.id),oldHtml,'Metadata rename rewrote prose bytes');
  console.log('PASS binder and editor use one canonical title; legacy bytes and independent heading preserved');

  await p.evaluate(()=>{const el=[...document.querySelectorAll('.pane .ProseMirror p')].find(x=>x.textContent.startsWith('Marcaj-35 ')),pane=el.closest('.pane');
   const editor=el.closest('.ProseMirror');editor.focus({preventScroll:true});
   const rng=document.createRange();rng.setStart(el.firstChild,4);rng.collapse(true);
   const sel=window.getSelection();sel.removeAllRanges();sel.addRange(rng);
   pane.scrollTop+=el.getBoundingClientRect().top-pane.getBoundingClientRect().top-50;
  });
  const a=await anchor(p);assert(a?.scroll>100&&a.caretInAnchor&&a.caret===4,JSON.stringify(a));
  await updateExternally(second);
  await shown().filter({hasText:second}).waitFor({timeout:12000});
  assert.equal(await row.getAttribute('aria-label'),second);
  await p.waitForTimeout(300);
  const b=await anchor(p);assert(b&&Math.abs(a.top-b.top)<=4,JSON.stringify({a,b}));
  assert(b.caretInAnchor&&b.caret===4&&b.focus===a.focus,JSON.stringify({a,b}));
  const inserted='<p>Insertion nouvelle qui ne doit pas déplacer votre lecture.</p>'.repeat(6);
  store.writeDoc(dir,chap.id,'docs',oldHtml.replace(innerHeading,innerHeading+inserted));
  await body.getByText('Insertion nouvelle qui ne doit pas déplacer votre lecture.',{exact:true}).first().waitFor({timeout:12000});
  await p.waitForTimeout(250);
  const c=await anchor(p);
  assert(c&&Math.abs(b.top-c.top)<=5,JSON.stringify({b,c}));
  assert(c.caretInAnchor&&c.caret===4&&c.focus===b.focus,JSON.stringify({b,c}));
  console.log('PASS MCP rename and external insertion preserve selected document, caret, focus and visual reading anchor');

  const disk=store.loadProject(dir);
  const html=compile.compileHtml(disk,id=>store.readDoc(dir,id),{toc:true,documentTitles:true});
  assert(html.includes('Un subtitlu de corp independent'),'Independent body heading is missing in compile');
  assert(!html.includes('Antet vechi'),'Stale legacy title in compile');
  assert(html.includes(second),'Canonical title missing');
  assert((html.match(/<a[^>]*>[^<]*Titlu canonic actualizat de MCP/g)||[]).length===1,'Generated ToC did not point to canonical title exactly once');
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('PASS Compile table of contents uses canonical title; no stale title or renderer errors');
  console.log(JSON.stringify({profileIsolated:true,project:dir,anchorBefore:a.top,anchorAfterRename:b.top,anchorAfterInsert:c.top,checks:3}));
 }finally{if(app)await app.close().catch(()=>{});}
})().catch(err=>{console.error(err);process.exitCode=1;});
