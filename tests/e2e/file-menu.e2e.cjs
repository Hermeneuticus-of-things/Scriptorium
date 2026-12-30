// Real Electron, with a temporary profile, lock directory, and synthetic book only.
// Build the integrated app first, then run with PNEUMA_ELECTRON_BIN if needed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron } = require('playwright');
const store = require('../../lib/store.cjs');

const root = path.resolve(__dirname, '../..');
// The Windows runner may give TEMP as RUNNER~1. Use the same canonical spelling as project:open.
const base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'pneuma-file-menu-e2e-')));
const profile = path.join(base, 'profile');
const appData = path.join(base, 'appData');
const dir = path.join(base, 'Editorial.scribner');
for (const d of [profile, appData]) fs.mkdirSync(d);
fs.writeFileSync(path.join(profile, 'settings.json'), JSON.stringify({
  aiEnabled:true, aiProvider:'ollama', recent: [], language: 'ro', reopenLastProject: false, checkUpdates: false,
  speechAutoInstall: false, dtedAutoUpdate: false, backupOnClose: false,
}));
const launcher = path.join(base, 'launcher');
fs.mkdirSync(launcher);
fs.writeFileSync(path.join(launcher, 'package.json'), JSON.stringify({ name: 'pneuma-file-menu-fixture', main: 'main.cjs' }));
// Electron on Windows can resolve RoamingAppData via the OS regardless of APPDATA.
// Set it before requiring the real main process, which captures its lock path.
fs.writeFileSync(path.join(launcher, 'main.cjs'), `
  const { app, session, Menu, dialog } = require('electron');
  app.setPath('appData', ${JSON.stringify(appData)});
  app.setPath('userData', ${JSON.stringify(profile)});
  app.setAppPath(${JSON.stringify(root)});
  app.whenReady().then(() => session.defaultSession.webRequest.onBeforeRequest(
    { urls: ['http://*/*', 'https://*/*'] }, (_, done) => done({ cancel: true })
  ));
  const buildMenu = Menu.buildFromTemplate;
  Menu.buildFromTemplate = function (template) {
    const menu = buildMenu.call(this, template);
    if (template.some(entry => entry.label === 'Fi\u0219ier')) global.__fixtureMenu = menu;
    return menu;
  };
  global.__fixtureOpen = [];
  global.__fixtureSave = [];
  dialog.showSaveDialog = async () => {
    const target = global.__fixtureSave.shift();
    return target ? { canceled: false, filePath: target } : { canceled: true };
  };
  dialog.showOpenDialog = async () => {
    const target = global.__fixtureOpen.shift();
    return target ? { canceled: false, filePaths: [target] } : { canceled: true, filePaths: [] };
  };
  // Only conversation and diff are synthetic. Audit Preuma uses the real local action.
  const agent = require(${JSON.stringify(path.join(root,'lib','ai.cjs'))});
  const run = agent.runAction;
  let proofreads=0;
  agent.runAction = (request, ...rest) => {
    if(request.action==='audit_preuma') return run(request,...rest);
    if(request.action==='continue') return Promise.resolve({action:'continue',text:'CONTINUED',provider:'synthetic'});
    if(request.action==='proofread' && ++proofreads>1) return Promise.resolve({action:'proofread',text:'Edited fixture paragraph.',provider:'synthetic'});
    if(!['ask','proofread'].includes(request.action)) throw Error('Unexpected provider request');
    return Promise.resolve({action:request.action,text:('Fixture '+request.action+' proposal. ').repeat(180),provider:'synthetic',model:'fixture'});
  };
  require(${JSON.stringify(path.join(root, 'electron', 'main.cjs'))});
`);
const p = store.createProject(dir, 'File workflow fixture', 'blank');
const a = store.newNode('text', 'First fixture document');
p.tree.find(n => n.root === 'draft').children = [a];
if (process.env.PNEUMA_RESUME_TEST==='1') {
  const b = store.newNode('text','Second fixture document');
  p.tree.find(n => n.root === 'draft').children.push(b);
  store.writeDoc(dir,b.id,'docs','<p>Long line</p>'.repeat(120)+'<p>Second body</p>');
}
store.saveProject(dir, p);
store.writeDoc(dir, a.id, 'docs', '<p>Original fixture body.</p>');

if(process.env.PNEUMA_SNAPSHOT_CHECK==='1')store.addSnapshot(dir,a.id,{name:'Earlier',date:new Date().toISOString(),html:'<p>Earlier fixture body.</p>'});
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function eventually(fn, label, timeout = 12000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await fn()) return;
    await pause(80);
  }
  assert.fail('Timed out: ' + label);
}
const menu = app => app.evaluate(() => (global.__fixtureMenu?.items || []).map(x => ({
  label: x.label, items: (x.submenu?.items || []).map(i => ({
    id: i.id, label: i.label, submenu: Boolean(i.submenu), accelerator: i.accelerator,
    items: i.submenu?.items.map(c => ({ id: c.id, label:c.label, enabled:c.enabled })),
  })),
})));
const invoke = (app, id) => app.evaluate(({ BrowserWindow }, id) => {
  const walk = items => (items || []).flatMap(i => [i, ...walk(i.submenu?.items)]);
  const item = walk(global.__fixtureMenu?.items).find(i => i.id === id || i.id?.startsWith('scoped:' + id + ':'));
  if (!item || !item.enabled) throw new Error('Native item unavailable: ' + id);
  const win = BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes('index.html'));
  item.click(item, win, {});
}, id);
const nextOpen = (app, p) => app.evaluate((_, p) => global.__fixtureOpen.push(p), p);
(async () => {
  let app;
  try {
    const env = { ...process.env, APPDATA: appData, LOCALAPPDATA: appData, XDG_CONFIG_HOME: appData };
    delete env.PORTABLE_EXECUTABLE_DIR;
    delete env.ELECTRON_RUN_AS_NODE;
    app = await _electron.launch({
      executablePath: process.env.PNEUMA_ELECTRON_BIN || require('electron'),
      args: [launcher, '--user-data-dir=' + profile, '--disable-background-networking'],
      env, cwd: root, timeout: 60000,
    });
    const page = await app.firstWindow({ timeout: 30000 });
    const paths = await app.evaluate(({ app }) => [app.getPath('userData'), app.getPath('appData')]);
    assert.deepEqual(paths.map(x => path.resolve(x)), [profile, appData], 'Unsafe test profile or lock directory');
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await eventually(async () => (await menu(app))[0]?.items.some(x => x.id?.startsWith('scoped:fileOpenProject:')), 'Home File menu');
    const home = await menu(app);
    assert.deepEqual(home.slice(0, 2).map(x => x.label), ['Fi\u0219ier', 'Program']);
    assert.equal(home.filter(x => x.label === 'Ajutor').length, 1, 'Home duplicated Help menu');
    assert(!home[0].items.some(x => ['save', 'compile'].includes(x.id)), 'Home has project-only actions');

    await nextOpen(app, dir);
    await invoke(app, 'fileOpenProject');
    const editor = page.locator('.ProseMirror').first();
    await editor.getByText('Original fixture body.', { exact: true }).waitFor();
    await eventually(async () => (await menu(app))[0]?.items.some(x => x.id === 'compile'), 'Editor File menu');
    await eventually(async () => (await menu(app))[0].items.some(x => x.items?.some(y => y.label === 'File workflow fixture' && !y.enabled)), 'recent menu reflects project');
    const help = (await menu(app)).find(m => m.label === 'Ajutor');
    assert.deepEqual(help.items.slice(0,2).map(i => i.label), ['Comenzi…','Setări…']);
    assert.equal(await page.locator('.tb-btn').filter({hasText:/Comenzi|Setări/}).count(), 0);
    for (const id of ['openCommandsHub','openSettingsHub']) {
      await invoke(app,id);
      const hub = page.locator('.settings-dialog');
      await hub.locator('.setting-search input').first().waitFor({timeout:5000});
      await hub.locator(':scope > button').last().click();
      await hub.waitFor({state:'hidden',timeout:5000});
    }
    console.log('PASS Help > Commands and Settings');
    assert.match((await menu(app)).at(-1).label,/Caută/);
    await invoke(app,'programSearch');
    const finder = page.locator('.help-finder');
    const query = finder.locator('input');
    await query.fill('cum creez o carte noua');
    await finder.getByRole('option').filter({hasText:/Creează o carte nouă/}).first().click();
    await finder.locator('.program-answer').getByText(/Pe ecranul de start/).waitFor();
    await query.fill('setari');
    await finder.getByText('Setări…',{exact:true}).first().click();
    await page.locator('.settings-dialog > button').last().click();
    console.log('PASS application search: article and settings');
    if (process.env.PNEUMA_RESUME_TEST==='1') {
      await page.getByText('Second fixture document',{exact:true}).first().click();
      await editor.getByText('Second body').click();
      await editor.press('End');
      const position = () => editor.evaluate(el=>{
        const state=el.editor.state;
        return {head:state.selection.head,scroll:Math.round(el.lastElementChild.getBoundingClientRect().top)};
      });
      const before = await position();
      await page.keyboard.type(' ABC');
      await editor.getByText('Second body ABC').waitFor();
      await invoke(app,'save');
      await page.getByText('First fixture document',{exact:true}).first().click();
      await editor.getByText('Original fixture body.').waitFor();
      await page.reload();
      await eventually(async () => (await menu(app))[0]?.items.some(x => x.id?.startsWith('scoped:fileOpenProject:')), 'Home reopened');
      await nextOpen(app,dir);
      await invoke(app,'fileOpenProject');
      await editor.getByText('Second body ABC').waitFor({timeout:5000});
      await eventually(async()=> (await position()).head===before.head+4,'restored cursor');
      const after = await position();
      console.log({before,after});
      assert(Math.abs(before.scroll-after.scroll)<5,'restored scroll');
      console.log('PASS resume last edit after browsing away and reopening');
      return;
    }
    if(process.env.PNEUMA_SNAPSHOT_CHECK==='1') await require('./snapshot-contrast.cjs')(page);
    if(process.env.PNEUMA_EXTERNAL_CHECK==='1'){
      await editor.getByText('Original fixture body.').click();
      await editor.press('Home');
      await editor.evaluate(e=>{ window.externalProbe={node:e,head:e.editor.state.selection.head}; });
      for(const text of ['External fixture body.', 'Original fixture body.']){
        store.writeDoc(dir,a.id,'docs','<p>'+text+'</p>');
        await editor.getByText(text,{exact:true}).waitFor({timeout:15000});
        assert(await editor.evaluate(e=>window.externalProbe?.node===e&&e.editor.state.selection.head===window.externalProbe.head));
      }
      console.log('PASS external edits preserve window, editor and caret');
    }
    await require('./live-mcp.cjs')(page,dir,a.id);
    if(process.env.PNEUMA_ONLY_LIVE==='1')return;
    const live = await menu(app);
    assert.deepEqual(live.slice(0, 3).map(x => x.label), ['Fi\u0219ier', 'Editare', 'Vizualizare']);
    const direct = live[0].items.filter(x => ['save', 'saveAs', 'compile'].includes(x.id));
    assert.deepEqual(direct.map(x => [x.id, x.submenu]), [['save', false], ['saveAs', false], ['compile', false]]);
    assert(live[0].items.some(x => x.items?.some(y => y.id === 'convertScrivProject')));
    assert(live[0].items.some(x => x.items?.some(y => y.label === 'File workflow fixture' && !y.enabled)));
    const commands=await app.evaluate(()=>{
      const walk=(items,trail=[])=>items.flatMap(item=>item.submenu?walk(item.submenu.items,[...trail,item.label]):
        item.type==='separator'?[]:[{path:[...trail,item.label].join(' → '),id:item.id,key:item.accelerator||''}]);
      return walk(global.__fixtureMenu.items);
    });
    if(process.env.PNEUMA_MENU_MATRIX==='1') fs.writeFileSync(path.join(root,'.qa','menu.json'),JSON.stringify(commands));
    const shortcuts=commands.map(c=>c.key).filter(Boolean);
    assert.equal(new Set(shortcuts).size,shortcuts.length);
    assert.equal(commands.filter(x=>x.id==='stats').length,1);
    assert.equal(commands.filter(x=>x.id==='findDoc').length,1);
    assert(!commands.some(x=>['wordFrequency','findSel','researchSel','glossaryAdd'].includes(x.id)));
    await assert.rejects(page.evaluate(p=>window.api.runAi({action:'audit_preuma',tool:'audit_run',dir:p}),base));
    await invoke(app,'findDoc');
    await page.locator('.find-bar input').first().fill('Original');
    await page.keyboard.press('Escape');
    await page.locator('.find-bar').waitFor({state:'hidden',timeout:4000});
    // TipTap restores focus on the next animation frame. Select only after that restoration.
    await editor.click();
    await editor.evaluate(el=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await eventually(()=>editor.evaluate(el=>el===document.activeElement),'editor regained focus');
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('Control+Shift+ArrowRight');
    await eventually(async()=> (await page.evaluate(()=>window.getSelection().toString())).trim()==='Original','selected Original');
    await eventually(async()=> (await page.locator('.footer-words').innerText()).includes('1 din 3'),'editor count reflects selection');
    await page.locator('.footer-stats').focus();
    await page.keyboard.press('Enter');
    const quick=page.locator('.statistics-dialog');
    await quick.waitFor({timeout:5000});
    assert.equal(await quick.locator('[data-scope]').inputValue(),'passage');
    assert.match(await quick.locator('[data-duration]').innerText(),/^1 cuvânt/);
    await quick.locator('[data-scope]').selectOption('document');
    await quick.locator('[data-pace]').selectOption('120');
    assert.equal(await quick.locator('[data-duration]').innerText(),'3 cuvinte · ≈ 2 s');
    await quick.locator('[data-scope]').selectOption('draft');
    assert.equal(await quick.locator('[data-duration]').innerText(),'3 cuvinte · ≈ 2 s');
    await quick.locator('.text-grow').click();
    assert(await quick.evaluate(el=>el.classList.contains('text-expanded')));
    await page.keyboard.press('Escape');
    assert(await quick.isVisible());
    await page.keyboard.press('Escape');
    await quick.waitFor({state:'hidden',timeout:3000});
    await invoke(app,'ai');
    const ai = page.locator('.ai-panel');
    await ai.getByRole('button',{name:'Audit Preuma'}).click({timeout:5000});
    await ai.locator('.agent-audit .ai-stream').getByText(/First fixture document/).waitFor({timeout:6000});
    const sample='Long synthetic composition. '.repeat(350);
    await ai.locator('.ai-question summary').click();
    const question=ai.locator('[data-ai-question]');
    await question.fill(sample);
    await question.press('Control+Enter');
    await ai.locator('.ai-result .ai-stream').waitFor({timeout:5000});
    await ai.locator('.ai-run').click();
    await ai.locator('.ai-diff').waitFor({timeout:5000});
    assert((await ai.locator('.ai-diff').innerText()).includes('Fixture proofread'));
    await question.evaluate(el=>{el.focus();el.setSelectionRange(3,27);el.scrollTop=100;});
    await page.locator('[data-panel=ai]').getByRole('button',{name:'Extinde',exact:true}).click();
    await page.keyboard.press('Escape');
    await page.locator('[data-panel=ai]').getByRole('button',{name:'Fereastră separată'}).click();
    await eventually(async()=>app.windows().find(w=>w!==page && w.url()==='about:blank'),'detached AI');
    const detached=app.windows().find(w=>w!==page && w.url()==='about:blank');
    await detached.locator('.ai-panel').waitFor({timeout:5000});
    assert.equal(await detached.evaluate(()=>typeof window.api),'undefined');
    assert((await detached.locator('.ai-diff').innerText()).length>3000);
    assert.equal(await detached.locator('.ai-history li').count(),2);
    await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL()==='about:blank').setSize(550,430));
    assert.equal(await detached.locator('[data-ai-question]').inputValue(),sample);
    await detached.locator('[data-ai-question]').evaluate(el=>{el.focus();el.setSelectionRange(3,27);el.scrollTop=100;});
    await detached.keyboard.press('Control+c');
    assert.equal(await app.evaluate(({clipboard})=>clipboard.readText()),sample.slice(3,27));
    assert.equal(await detached.locator('[data-ai-question]').evaluate(el=>el.scrollTop),100);
    await detached.close({runBeforeUnload:true});
    await question.waitFor({timeout:5000});
    assert.equal(await question.inputValue(),sample);
    await eventually(async()=>await question.evaluate(el=>el.scrollTop===100 && el===document.activeElement),'scroll and focus restored',3000);
    assert(await question.evaluate(el=>el===document.activeElement));
    assert.deepEqual(await question.evaluate(el=>[el.selectionStart,el.selectionEnd]),[3,27]);
    assert.equal(await ai.locator('.agent-audit .ai-stream').count(),1);
    await page.locator('[data-panel=ai]').getByRole('button',{name:'Fereastră separată'}).click();
    await eventually(async()=>app.windows().find(w=>w!==page && w.url()==='about:blank'),'second detach');
    const large=app.windows().find(w=>w!==page && w.url()==='about:blank');
    await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL()==='about:blank').setSize(1280,800));
    await large.getByRole('button',{name:'Reatașează'}).click({timeout:4000});
    await question.waitFor({timeout:4000});
    assert.equal(await question.inputValue(),sample);
    console.log('PASS Audit Preuma via ai:run and native detach/resize/close/restore');
    await ai.getByRole('button',{name:'Respinge / Închide'}).click();
    await editor.click();
    await page.keyboard.press('Home');
    await ai.locator('.ai-taskbar select').selectOption('document');
    await ai.locator('.ai-run').click();
    await editor.locator('.proposal-new').first().waitFor({timeout:4000});
    assert.equal(await editor.locator('.proposal-new').count(),2);
    assert.equal(store.readDoc(dir,a.id),'<'+'p>Original fixture body.</p>');
    await ai.getByRole('button',{name:'Respinge',exact:true}).last().click({timeout:2000});
    const apply=ai.getByRole('button',{name:'Aplică propunerea în text'});
    assert(await apply.isDisabled());
    await editor.locator('.proposal-new').first().click();
    await apply.click();
    await eventually(async()=>await editor.innerText()==='Edited fixture body.','only accepted fragment applied');
    await editor.click();
    await page.keyboard.press('Control+z');
    await eventually(async()=>await editor.innerText()==='Original fixture body.','single undo for AI change');
    await editor.click();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await eventually(async()=>await editor.evaluate(el=>el.contains(getSelection().anchorNode)&&getSelection().anchorOffset===1),'caret after O',2500);
    const more=ai.locator('.ai-chip-action[data-ai-action=continue]');
    await more.click();
    await ai.getByRole('button',{name:'Respinge / Închide'}).click();
    assert.equal(await editor.innerText(),'Original fixture body.');
    await more.click();
    await ai.getByRole('button',{name:'Inserează',exact:true}).click();
    await eventually(async()=>await editor.innerText()==='OCONTINUEDriginal fixture body.','inline continuation at caret');
    await editor.click();
    await page.keyboard.press('Control+z');
    await eventually(async()=>await editor.innerText()==='Original fixture body.','undo continuation');
    console.log('PASS fragment rejection, partial acceptance in editor, inline continuation, cancel and undo');
    await invoke(app,'ai');
    if(!await page.locator('.inspector').count())await invoke(app,'toggleInspector');
    const notes=page.locator('[data-panel=notes]');
    await notes.locator('.notes .ProseMirror').waitFor({timeout:5000});
    const typography = el => {
      const {fontFamily,fontSize,color}=getComputedStyle(el);
      return [fontFamily,fontSize,color];
    };
    const bookStyle=await editor.evaluate(typography);
    const inspector=page.locator('aside.inspector');
    assert.equal((await inspector.evaluate(typography))[1],'14px');
    async function inspectorSettings() {
      await invoke(app,'settings');
      const dialog=page.locator('.settings-dialog');
      await dialog.getByRole('tab',{name:'Aspect',exact:true}).click({timeout:5000});
      await dialog.locator('[data-look-section=inspector]').click();
      return dialog.locator('[data-section=inspector]');
    }
    const look=await inspectorSettings();
    await look.locator('select').selectOption('Georgia, serif');
    await look.locator('input[type=number]').fill('18');
    await look.getByLabel('Culoarea textului').evaluate(input=>{
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'#254267');
      input.dispatchEvent(new Event('input',{bubbles:true}));
      input.dispatchEvent(new Event('change',{bubbles:true}));
    });
    const expected=['Georgia, serif','18px','rgb(37, 66, 103)'];
    assert.deepEqual(await look.locator('.insp-example').evaluate(typography),expected);
    await page.locator('.settings-dialog .actions button.primary').last().click();
    await look.waitFor({state:'hidden',timeout:5000});
    await eventually(async()=> (await page.evaluate(()=>window.api.getSettings())).inspFontSize===18,'saved Inspector size');
    const tabs=inspector.locator(':scope > .tabs [role=tab]');
    assert.equal(await tabs.count(),5);
    for (const i of [1,2,3,4,0]) {
      await tabs.nth(i).click({timeout:4000});
      const mismatches=await inspector.evaluate((root,expected)=>[...root.querySelectorAll('*')].filter(el=>{
        if (!el.offsetWidth || el.closest('svg') || !([...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()) || el.matches('textarea,input[type=text],select'))) return false;
        const s=getComputedStyle(el);
        return s.fontFamily!==expected[0] || s.fontSize!==expected[1] || s.color!==expected[2];
      }).map(el=>el.tagName+'.'+el.className),expected);
      assert.deepEqual(mismatches,[],'inconsistent Inspector tab '+i+': '+mismatches.join(','));
    }
    assert.deepEqual(await editor.evaluate(typography),bookStyle);
    console.log('PASS saved Inspector typography on five tabs; unchanged editor');
    await notes.getByRole('button',{name:'Fereastră separată'}).click();
    await eventually(async()=>app.windows().find(w=>w!==page && w.url()==='about:blank'),'notes window');
    const notesWin=app.windows().find(w=>w!==page && w.url()==='about:blank');
    const note=notesWin.locator('.notes .ProseMirror');
    assert.deepEqual(await note.evaluate(typography),expected);
    await note.click({timeout:4000});
    await notesWin.keyboard.type('Synthetic note for reattachment');
    await notesWin.close({runBeforeUnload:true});
    await notes.getByText('Synthetic note for reattachment').waitFor({timeout:5000});
    console.log('PASS detached notes editing and restore');
    await editor.click();
    await page.keyboard.press('End');
    await page.keyboard.type(' Saved from File.');
    await invoke(app, 'save');
    await eventually(() => store.readDoc(dir, a.id).includes('Saved from File.'), 'saved fixture body');

    await invoke(app, 'stats');
    const stats = page.getByRole('dialog', { name: 'Statistici' });
    await stats.locator('[data-stats=manuscript]').waitFor();
    const audit = stats.locator('[data-adaptive-audit]');
    await audit.locator(':scope > summary').click();
    await audit.getByLabel('Profil Audit Preuma').selectOption('fiction');
    await audit.getByLabel('Prag de cuvinte').fill('19');
    await audit.getByRole('button',{name:'Salvează pentru carte'}).click();
    await audit.getByText('Salvat pentru această carte').waitFor({timeout:5000});
    const resolveActive = p => page.evaluate(dir=>window.api.runAi({action:'audit_preuma',tool:'audit_resolve',dir}),p);
    assert.equal((await resolveActive(dir)).profile.sentenceWords,19);
    await page.keyboard.press('Escape');
    await stats.waitFor({state:'hidden'});
    await invoke(app,'stats');
    await audit.locator(':scope > summary').click();
    assert.equal(await audit.getByLabel('Prag de cuvinte').inputValue(),'19');
    await audit.locator('.audit-chapters summary').click();
    assert.match(await audit.innerText(),/eșantion scurt/);
    await audit.getByRole('button', {name:'Analizează manuscrisul salvat'}).click();
    await audit.getByText(/Indicii de recitit/).waitFor({ timeout: 10000 });
    assert.match(await audit.innerText(), /First fixture document/);
    await audit.locator(':scope > summary').click();
    await stats.locator('.stats-text-details summary').click();
    await stats.getByRole('tab', { name: /Frecven/ }).click();
    assert.equal(await stats.getByRole('tab', { name: /Frecven/ }).getAttribute('aria-selected'), 'true');
    assert((await stats.locator('[data-stats=manuscript]').innerText()).includes('lectur'));
    await page.keyboard.press('Escape');
    await stats.waitFor({state:'hidden'});
    await invoke(app, 'compile');
    const compileDialog = page.locator('.compile-dialog');
    await compileDialog.waitFor();
    await compileDialog.locator('select').filter({ has: page.locator('option[value=html]') }).first().selectOption('html');
    const compiled = path.join(base, 'compiled.html');
    await app.evaluate((_, compiled) => global.__fixtureSave.push(compiled), compiled);
    await compileDialog.locator('.cd-actions button.primary').click();
    await eventually(() => fs.existsSync(compiled) && fs.readFileSync(compiled, 'utf8').includes('Saved from File.'), 'real HTML compiled with fixture body');
    if (await compileDialog.count()) await page.keyboard.press('Escape');
    await compileDialog.waitFor({ state: 'hidden' });

    await nextOpen(app, base);
    await invoke(app, 'saveAs');
    const input = page.locator('.prompt-popover input');
    await input.fill('File saved copy');
    await input.press('Enter');
    await eventually(async () => (await page.evaluate(() => window.api.getSettings())).recent[0]?.title === 'File saved copy', 'saved project copy');
    const copy = await page.evaluate(async () => (await window.api.getSettings()).recent[0].dir);
    assert.deepEqual((await resolveActive(copy)).saved,{});
    await assert.rejects(resolveActive(dir));
    console.log('PASS saved Audit Preuma profile, agent reload, Save As isolation and stale scope rejection');
    assert.notEqual(copy, dir);
    assert(store.readDoc(copy, a.id).includes('Saved from File.'));
    await editor.getByText(/Saved from File/).waitFor();
    await editor.click();
    await page.keyboard.press('End');
    await page.keyboard.type(' Copy-only edit.');
    await invoke(app, 'save');
    await eventually(() => store.readDoc(copy, a.id).includes('Copy-only edit.'), 'new project lock allows saves');
    assert(!store.readDoc(dir, a.id).includes('Copy-only edit.'), 'Save As altered the source project');

    await eventually(async () => (await menu(app))[0]?.items.some(x => x.id?.startsWith('scoped:fileNewProject:')), 'File New after a copy');
    await invoke(app, 'fileNewProject');
    await input.waitFor();
    await page.keyboard.press('Escape');
    await input.waitFor({state:'hidden'});
    assert(await editor.getByText(/Saved from File/).count(), 'Cancel New displaced the open project');
    await invoke(app, 'fileNewProject');
    await nextOpen(app, base);
    await input.fill('New from File');
    await page.locator('.prompt-popover .new-book-format summary').click();
    const format = {align:'justify',font:'Arial',size:20,weight:'bold'};
    for (const [k,v] of Object.entries(format)) await page.locator('[data-book-format='+k+']').selectOption(String(v));
    await input.press('Enter');
    await eventually(async () => (await page.evaluate(() => window.api.getSettings())).recent[0]?.title === 'New from File', 'new project created');
    const fresh = await page.evaluate(async ()=>(await window.api.getSettings()).recent[0].dir);
    assert.deepEqual(store.loadProject(fresh).defaultFormatting,format);
    await eventually(async()=>editor.evaluate(el=>{
      const style=getComputedStyle(el);
      return style.textAlign==='justify' && style.fontFamily==='Arial' && style.fontWeight==='700' && style.fontSize==='20px';
    }),'new book format visible');
    console.log('PASS new book alignment, font, size and weight on disk and in editor');
    assert.deepEqual(errors, []);
    console.log('PASS native File first: home and editor, real recent projects, Open, Save, Save As with writable isolated copy, actual HTML Compile, New cancel/create');
  } finally { if (app) {
    const child=app.process();
    const exited=new Promise(resolve=>{
      if(child.exitCode!==null||child.signalCode)resolve();
      else child.once('exit',resolve);
    });
    const timer=setTimeout(()=>{if(child.exitCode===null&&!child.signalCode)child.kill();},5000);
    try {
      await Promise.race([exited,app.evaluate(({app})=>{setTimeout(()=>app.exit(0),100);}).catch(()=>{})]);
      await exited;
    }finally{clearTimeout(timer);}
    console.log('File workflow fixture closed');
  } }
})().then(
  // Chromium has exited and MCP clients have closed. A Playwright pipe can still keep
  // the standalone Node runner alive on Xvfb, preventing the next suite from starting.
  () => process.exit(process.exitCode || 0),
  error => { console.error(error); process.exit(1); },
);
