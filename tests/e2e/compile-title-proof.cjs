const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron } = require('playwright');
const store = require('../../lib/store.cjs');
const ROOT = path.join(__dirname, '../..');

(async () => {
  console.log('Starting isolated Compile proof');
  const temp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'pneuma-proof-')));
  const dir = path.join(temp, 'Proof.scribner');
  const project = store.createProject(dir, 'Export proof');
  const doc = project.tree[0].children.find(n => n.type === 'text') || store.newNode('text', 'Current heading');
  doc.title = 'Current heading';
  doc.canonicalBodyHeading = 'Previous heading';
  doc.includeInCompile = true;
  project.tree[0].children = [doc];
  const back=store.newNode('folder','Extra pages');
  const glossary=store.newNode('text','Glossary');
  back.children=[glossary];
  project.tree[1].children.push(back);
  project.compile={...project.compile,output:'pdf',backMatterByOutput:{pdf:back.id,html:back.id}};
  store.saveProject(dir, project);
  store.writeDoc(dir,glossary.id,'docs','<p>EXTRA_PAGES</p>');
  store.writeDoc(dir, doc.id, 'docs', '<h1>Previous heading</h1><p>Fixture body<span data-footnote="NOTE_FIXTURE"></span></p>');
  store.writeDoc(dir,doc.id,'notes','<p>PRIVATE_INSPECTOR</p>');
  const app = await _electron.launch({ executablePath: require('electron'), args: ['.', '--no-sandbox', '--user-data-dir=' + path.join(temp, 'config')], cwd: ROOT });
  try {
    await app.evaluate(({dialog, Menu}, dir) => {
      const build = Menu.buildFromTemplate;
      Menu.buildFromTemplate = function(items) {
        const menu = build.call(Menu, items);
        if (menu.items[0]?.submenu?.items.some(i => i.id === 'compile')) global.__proofFileMenu = menu.items[0];
        return menu;
      };
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
      dialog.showSaveDialog = async () => { throw Error('Proof opened the save dialog'); };
    }, dir);
    const page = await app.firstWindow(); page.setDefaultTimeout(20000);
    await page.getByRole('button', { name: /Deschide.*proiect Pneuma Sofer|Open.*Pneuma Sofer project/i }).first().click();
    await page.locator('.pane .ProseMirror').first().waitFor();
    const clickCompile = () => app.evaluate(({ BrowserWindow, Menu }) => {
      const win = BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes('index.html'));
      const file = global.__proofFileMenu || (win?.getMenu?.() || Menu.getApplicationMenu())?.items[0];
      const item = file?.submenu?.items.find(i => i.id === 'compile');
      if (!item?.enabled || !win) return false;
      item.click(item, win, {});
      return true;
    });
    let dispatched = false;
    for (let i = 0; i < 50 && !dispatched; i++) {
      dispatched = await clickCompile();
      if (!dispatched) await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert(dispatched, 'Compile is unavailable in native File menu');
    const dlg = page.locator('.compile-dialog');
    await dlg.waitFor();
    const projectBefore = fs.readFileSync(path.join(dir, 'project.json'), 'utf8');
    const docBefore = store.readDoc(dir, doc.id);
    const proofButton = dlg.getByRole('button', { name: /Probă înainte de export|Pre-export proof/i });
    const previewButton=dlg.locator('.cd-actions button').filter({hasText:/^Previzualizare$|^Preview$/});
    const preview=dlg.locator('.cd-preview iframe');
    const checkPreview=async (extra)=>{
      await previewButton.click();
      await preview.waitFor();
      const html=await preview.getAttribute('srcdoc');
      assert(html.includes('Fixture body'));
      assert.equal(html.includes('EXTRA_PAGES'),extra);
      assert.equal(html.includes('NOTE_FIXTURE'),extra);
      assert.equal(await dlg.locator('.cd-title-proof,.cd-main:visible,.cd-formats:visible').count(),0);
      for(const size of [[1024,720],[1600,960]]){
        await app.evaluate(({BrowserWindow},size)=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('index.html')).setSize(...size),size);
        await page.waitForTimeout(150);
        const area=await preview.boundingBox(), footer=await dlg.locator('.cd-actions').boundingBox();
        assert(area.height>120 && area.y+area.height<=footer.y+1,JSON.stringify({area,footer}));
      }
    };
    const choose=dlg.locator('.cd-choose');
    await dlg.locator('.text-grow').click();
    await choose.click();
    assert(await dlg.locator('.cd-actions .primary').isDisabled());
    await dlg.locator('.picker-item label').filter({hasText:'Current heading'}).locator('input').check();
    for(const [mode,expected,excluded] of [
      ['footnotes','NOTE_FIXTURE',/Fixture body|PRIVATE_INSPECTOR|EXTRA_PAGES/],
      ['inspector','PRIVATE_INSPECTOR',/Fixture body|NOTE_FIXTURE|EXTRA_PAGES/],
      ['text','Fixture body',/PRIVATE_INSPECTOR|NOTE_FIXTURE|EXTRA_PAGES/]
    ]){
      await dlg.locator('.picker-tools select').selectOption(mode);
      await previewButton.click();
      await preview.waitFor();
      const html=await preview.getAttribute('srcdoc');
      assert(html.includes(expected),mode);
      assert(!excluded.test(html),mode);
      await choose.click();
    }
    await dlg.locator('.picker-tools input[type=search]').fill('Glossary');
    await dlg.locator('.picker-item label').filter({hasText:'Glossary'}).locator('input').check();
    // Use the same selection for every format, including text-only accessible books.
    for (const [format,ext] of [['html','html'],['epub','epub'],['epubtts','tts.epub'],['daisy','zip']]) {
      await dlg.locator('.cd-top select').first().selectOption(format);
      const target=path.join(temp,'chosen.'+ext);
      await app.evaluate(({dialog,shell},filePath)=>{
        dialog.showSaveDialog=async()=>({canceled:false,filePath});
        shell.showItemInFolder=()=>{};
      },target);
      await dlg.locator('.cd-actions .primary').click();
      await dlg.locator('.ok').waitFor();
      const bytes=fs.readFileSync(target);
      let saved=bytes.toString();
      if(format!=='html'){
        const zip=await require('jszip').loadAsync(bytes);
        assert(!Object.keys(zip.files).some(name=>/\.(mp3|wav|m4a|aac)$/i.test(name)));
        if(format==='epubtts'){
          assert(zip.file(/\.smil$/).length>0);
          assert((await zip.file('OEBPS/content.opf').async('string')).includes('media-overlay='));
        }
        const files=format==='daisy' ? [zip.file('book.xml')] : zip.file(/ch[0-9]+\.xhtml$/);
        saved=(await Promise.all(files.map(file=>file.async('string')))).join(' ');
        console.log('PASS text export',format);
      }
      assert(saved.includes('EXTRA_PAGES') && saved.includes('Fixture body'));
      assert(!/NOTE_FIXTURE|PRIVATE_INSPECTOR/.test(saved));
    }
    await app.evaluate(({dialog})=>{dialog.showSaveDialog=async()=>{throw Error('Unexpected save dialog')};});
    await dlg.locator('.cd-top select').first().selectOption('pdf');
    await dlg.locator('.cd-top button').filter({hasText:/Conținut și opțiuni|Contents and options/}).click();
    assert.equal(fs.readFileSync(path.join(dir, 'project.json'), 'utf8'), projectBefore);
    await checkPreview(true);
    await proofButton.click();
    await dlg.locator('.cd-title-proof').waitFor();
    assert.equal(await preview.count(),0);
    assert(await dlg.evaluate(el=>el.classList.contains('text-expanded')));
    await dlg.locator('.text-grow').click();
    await dlg.locator('.cd-only').click();
    await checkPreview(false);
    const pdfTarget=path.join(temp,'manuscript.pdf');
    await app.evaluate(({dialog},filePath)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath});},pdfTarget);
    await dlg.locator('.cd-actions .primary').click();
    await dlg.locator('.ok').waitFor({timeout:30000});
    assert(fs.readFileSync(pdfTarget).subarray(0,4).toString()==='%PDF');
    console.log('Manuscript PDF',pdfTarget);
    const png=fs.readFileSync(path.join(ROOT,'build/icon.png'));
    const imageName=store.writeMedia(dir,doc.id,'png',png);
    const imageTarget=path.join(temp,'image.png');
    await app.evaluate(({dialog},filePath)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath});},imageTarget);
    await page.evaluate(({dir,imageName})=>window.api.saveImage(dir,imageName),{dir,imageName});
    assert(fs.readFileSync(imageTarget).equals(png));
    await app.evaluate(({dialog})=>{dialog.showSaveDialog=async()=>({canceled:true});});
    assert.equal(await page.evaluate(({dir,imageName})=>window.api.saveImage(dir,imageName),{dir,imageName}),null);
    await proofButton.click();
    const proof = dlg.locator('.cd-title-proof');
    await proof.getByText('Previous heading', { exact: false }).first().waitFor();
    assert.match(await proof.innerText(), /Antet anterior recunoscut|Recognized earlier heading/);
    const output = dlg.locator('.cd-top select').first();
    await output.selectOption('html');
    await proof.waitFor({state:'hidden'});
    await proofButton.click();
    await proof.waitFor();
    assert.equal(store.readDoc(dir, doc.id), docBefore);
    assert.equal(store.readDoc(dir,glossary.id),'<p>EXTRA_PAGES</p>');
    await proof.getByRole('button', {name:/Mergi la document|Go to document/}).first().click();
    await dlg.waitFor({ state: 'hidden' });
    await page.locator('.pane .ProseMirror').first().waitFor();
    console.log('Electron Compile: proof, stale-option invalidation, navigation and no fixture writes verified.');
  } finally {
    await app.evaluate(({app})=>{setTimeout(()=>app.exit(0),500);}).catch(()=>{});
    await app.close().catch(()=>{});
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
