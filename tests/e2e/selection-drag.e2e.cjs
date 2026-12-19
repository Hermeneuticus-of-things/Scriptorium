// Real Electron draft-editor mouse drag against an isolated, synthetic large book.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { _electron } = require('playwright');
const store = require('../../lib/store.cjs');
const root = path.resolve(__dirname, '../..');
const typewriterFixture = !process.argv.includes('--external');
const letters = Number(process.argv.find(arg=>arg.startsWith('--letters='))?.split('=')[1] || 6);
if (![1,5,6].includes(letters)) throw Error('Choose a fixture selection of one letter, five letters, or a six-letter word.');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pneuma-selection-e2e-'));
const profile = path.join(base, 'profile'), appData = path.join(base, 'appData');
const launcher = path.join(base, 'launcher'), dir = path.join(base, 'Fixture.scribner');
for (const d of [profile, appData, launcher]) fs.mkdirSync(d);
fs.writeFileSync(path.join(profile, 'settings.json'), JSON.stringify({ recent:[], language:'ro', reopenLastProject:false, checkUpdates:false, speechAutoInstall:false, dtedAutoUpdate:false, backupOnClose:false, typewriter:typewriterFixture }));
fs.writeFileSync(path.join(launcher, 'package.json'), JSON.stringify({ name: 'pneuma-drag-fixture', main: 'main.cjs' }));
fs.writeFileSync(path.join(launcher, 'main.cjs'), `
  const { app, session } = require('electron');
  app.setPath('appData', ${JSON.stringify(appData)});
  app.setPath('userData', ${JSON.stringify(profile)});
  app.setAppPath(${JSON.stringify(root)});
  app.whenReady().then(() => session.defaultSession.webRequest.onBeforeRequest(
    { urls: ['http://*/*', 'https://*/*'] }, (_, done) => done({ cancel: true })
  ));
  require(${JSON.stringify(path.join(root, 'electron', 'main.cjs'))});
`);
const p = store.createProject(dir, 'Gesture fixture', 'blank');
const node = store.newNode('text', 'Antet initial');
p.tree.find(row => row.root === 'draft').children = [node];
store.saveProject(dir, p);
const atStart = !typewriterFixture && !process.argv.includes('--middle');
const marker = 'Mijloc: ';
const line = marker + 'alegem raspunsul cu rabdare si atentie.';
const content = Array.from({ length: 92 }, (_, i) => '<p>' + (i === (atStart ? 1 : 40) ? line : 'Rind ' + i + '. ' + 'Proba de lectura editoriala. '.repeat(5)) + '</p>').join('');
const extra = '<p>Bloc extern nou.</p>'.repeat(6);
store.writeDoc(dir, node.id, 'docs', content);
const externalBody = content.replace(atStart ? '<p>Rind 0.' : '<p>Rind 10.', extra + (atStart ? '<p>Rind 0.' : '<p>Rind 10.'));

async function viewport(page) {
  return page.evaluate(prefix => {
    const el = Array.from(document.querySelectorAll('.pane .ProseMirror p')).find(row => row.textContent.startsWith(prefix));
    const host = el.closest('.pane');
    const box = el.getBoundingClientRect(), pane = host.getBoundingClientRect();
    const sel = getSelection();
    return { top: box.top-pane.top, scroll: host.scrollTop, selection: sel.toString(), anchor: sel.anchorOffset, focus: sel.focusOffset };
  }, marker);
}

async function points(page, indexes = [8, 24, 36]) {
  return page.getByText(line, { exact: true }).evaluate((el, offsets) => {
    const at = i => {
      const r = document.createRange();
      r.setStart(el.firstChild, i);
      r.collapse(true);
      const q = r.getBoundingClientRect();
      const y=Math.round((q.top+q.bottom)/2);
      for (const delta of [3,2,1,0,-1,-2]) {
        const x=Math.round(q.left)+delta;
        const hit=document.caretRangeFromPoint(x,y);
        if(hit?.startContainer===el.firstChild && hit.startOffset===i) return { x,y };
      }
      throw Error('Could not resolve exact glyph boundary '+i);
    };
    return offsets.map(at);
  }, indexes);
}

async function moveSlow(page, from, to, steps = 8) {
  for(let i=1;i<=steps;i++) {
    await page.mouse.move(from.x+(to.x-from.x)*i/steps, from.y+(to.y-from.y)*i/steps);
    await page.waitForTimeout(35);
  }
}

async function drag(page, inject, probe = async () => {}, prepare = null) {
  // Chromium recognizes rapid consecutive clicks at the same coordinates as a double click.
  await page.waitForTimeout(600);
  await page.keyboard.press('ArrowLeft');
  const box = page.getByText(line,{ exact:true });
  await box.evaluate((el, nearStart) => {
    const host = el.closest('.pane');
    if (nearStart) host.scrollTop = 0;
    else host.scrollTop += el.getBoundingClientRect().top-host.getBoundingClientRect().top-105;
  }, atStart);
  const a = await viewport(page);
  assert(atStart ? a.scroll <= 1 && a.top > 10 : a.scroll > 200 && a.top >= 85 && a.top <= 125, JSON.stringify(a));
  const [start, middle, end] = await points(page);
  if (prepare) await prepare(start);
  await page.mouse.move(start.x,start.y);
  await page.mouse.down();
  let before, held, after;
  try {
    await moveSlow(page,start,middle);
    before = await viewport(page);
    assert.equal(before.selection, line.slice(8,24), 'baseline held range');
    await inject();
    await page.waitForTimeout(1400);
    held = await viewport(page);
    await probe();
    await moveSlow(page,middle,end);
    await page.waitForTimeout(100);
    if ((await viewport(page)).selection !== line.slice(8,36)) {
      await page.mouse.move(end.x,end.y+1);
      await page.waitForTimeout(100);
    }
  } finally { await page.mouse.up(); }
  await page.waitForTimeout(300);
  after = await viewport(page);
  const debug = JSON.stringify({before,held,after,start,middle,end, hit:await page.evaluate(pt=>document.elementFromPoint(pt.x,pt.y)?.outerHTML?.slice(0,240),end)});
  assert.equal(held.selection, before.selection, 'range moved during mouse-down: ' + debug);
  assert(Math.abs(held.top-a.top)<=4 && Math.abs(after.top-a.top)<=4, 'viewport shifted: ' + debug);
  assert.equal(after.selection, line.slice(8,36), 'final drag range: ' + debug);
}

(async () => {
  let app;
  try {
    const env = {...process.env}; delete env.PORTABLE_EXECUTABLE_DIR; delete env.ELECTRON_RUN_AS_NODE;
    app = await _electron.launch({ executablePath:process.env.PNEUMA_ELECTRON_BIN || require('electron'), args:[launcher,'--user-data-dir='+profile,'--disable-background-networking'],cwd:root,env,timeout:60000 });
    const page = await app.firstWindow({timeout:30000});
    assert.deepEqual((await app.evaluate(({app})=>[app.getPath('userData'),app.getPath('appData')])).map(x=>path.resolve(x)), [profile,appData]);
    const errors=[]; page.on('pageerror', e=>errors.push(e.message));
    if (typewriterFixture) {
      await page.evaluate(() => localStorage.setItem('pneuma-editor-view', JSON.stringify({ zoom:125 })));
      await page.reload();
    }
    await app.evaluate(({dialog},fixture)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[fixture]});},dir);
    await page.getByRole('button',{name:/deschide un proiect pneuma/i}).click({timeout:15000});
    await page.locator('.binder [data-node-id="'+node.id+'"]').click();
    const editor = page.locator('.pane .ProseMirror').first();
    await editor.getByText(line,{exact:true}).waitFor();
    if (typewriterFixture) {
      await page.locator('.pane .page.typewriter').waitFor();
      assert.equal(await page.locator('.pane .page.typewriter').evaluate(el=>el.style.getPropertyValue('--zoom')),'1.25');
      const target = editor.getByText(line,{exact:true});
      await target.evaluate(el=>{
        const host=el.closest('.pane');
        host.scrollTop += el.getBoundingClientRect().top-host.getBoundingClientRect().top-105;
      });
      const before = await viewport(page);
      const [start,end] = await points(page,[8,8+letters]);
      if (process.argv.includes('--long')) {
        const pane = await page.locator('.pane').first().boundingBox();
        await page.mouse.move(start.x,start.y); await page.mouse.down();
        try {
          await moveSlow(page,start,{x:start.x,y:Math.round(pane.y+pane.height+8)},22);
          await page.waitForTimeout(1700);
          const held=await viewport(page);
          assert(held.scroll>before.scroll+180, 'native edge autoscroll did not advance: '+JSON.stringify({before:before.scroll,held:held.scroll,pane}));
          assert((held.selection.match(/Rind \d+/g)||[]).length>=4,'long drag must span multiple named paragraphs');
        } finally { await page.mouse.up(); }
        const after=await viewport(page);
        assert((after.selection.match(/Rind \d+/g)||[]).length>=4,'long selection survives release');
        const copy=await editor.evaluate(el=>{
          const dt=new DataTransfer();
          el.dispatchEvent(new ClipboardEvent('copy',{clipboardData:dt,bubbles:true,cancelable:true}));
          return dt.getData('text/plain');
        });
        assert.equal(copy.replace(/\s+/g,' '),after.selection.replace(/\s+/g,' '));
        assert.equal(errors.length,0,errors.join('\n'));
        console.log('PASS typewriter at 125%: native edge autoscroll, multi-paragraph selection and copy');
        return;
      }
      await page.mouse.move(start.x,start.y); await page.mouse.down();
      try {
        await moveSlow(page,start,end);
        await page.waitForTimeout(700);
        const during = await viewport(page);
        assert(Math.abs(during.top-before.top)<=4, 'typewriter jumped while mouse held: '+JSON.stringify({before,during}));
        assert.equal(during.selection,line.slice(8,8+letters),'exact text selected after held drag');
      } finally { await page.mouse.up(); }
      await page.waitForTimeout(300);
      assert(Math.abs((await viewport(page)).top-before.top)<=4,'typewriter jumped after mouse release');
      const copy=()=>editor.evaluate(el=>{
        const dt=new DataTransfer();
        el.dispatchEvent(new ClipboardEvent('copy',{clipboardData:dt,bubbles:true,cancelable:true}));
        return dt.getData('text/plain');
      });
      if (letters !== 6) {
        assert.deepEqual([await copy(),await copy()],[line.slice(8,8+letters),line.slice(8,8+letters)]);
        assert.equal(errors.length,0,errors.join('\n'));
        console.log('PASS typewriter at 125%: '+letters+' letters, repeated copy and stable viewport');
        return;
      }
      await page.keyboard.press('ArrowRight');
      await page.keyboard.insertText('X');
      const savedTyped=()=>/Mijloc: [^<]*X[^<]*</.test(store.readDoc(dir,node.id));
      await page.waitForTimeout(800);
      assert(Math.abs((await viewport(page)).scroll-before.scroll)>80,'keyboard caret no longer recenters');
      const deadline=Date.now()+6500;
      while (!savedTyped() && Date.now()<deadline) await page.waitForTimeout(100);
      assert(store.readDoc(dir,node.id).includes('alegemX'), 'fixture typing autosaves');
      assert.equal(errors.length,0,errors.join('\n'));
      console.log('PASS typewriter at 125%: '+letters+' letters, stable drag, keyboard recenter and autosave');
      return;
    }
    await drag(page, async()=>{});
    console.log('PASS deliberate mouse drag with no update');
    const title = 'Antet de la un editor extern care este suficient de lung pentru o rupere de rind in mai multe locuri. '.repeat(3);
    await drag(page, async()=>{
      store.updateProject(dir, project => {
        store.findNode(project.tree,node.id).title=title;
        return project;
      });
      store.writeDoc(dir,node.id,'docs',externalBody);
    });
    await page.locator('.pane .doc-title').first().filter({hasText:title.trim()}).waitFor({state:'attached'});
    await editor.getByText('Bloc extern nou.',{exact:true}).first().waitFor({state:'attached'});
    console.log('PASS simultaneous external rename and insertion while pointer is down');
    await editor.getByText(line,{exact:true}).evaluate(el=>{
      const host=el.closest('.pane');
      host.scrollTop += el.getBoundingClientRect().top-host.getBoundingClientRect().top-105;
    });
    const a=await viewport(page);
    const mid=(await points(page))[1];
    await page.mouse.move(mid.x,mid.y); await page.mouse.wheel(0,490);
    await page.waitForTimeout(300);
    const b=await viewport(page);
    assert(b.scroll > a.scroll + 220, JSON.stringify({a,b}));
    assert.equal(errors.length,0,errors.join('\n'));
    console.log('PASS deliberate wheel scrolling remains enabled');
  } finally {
    if(app) {
      await app.evaluate(({ app }) => { setTimeout(() => app.exit(0), 75); }).catch(()=>{});
      await app.close().catch(()=>{});
    }
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
