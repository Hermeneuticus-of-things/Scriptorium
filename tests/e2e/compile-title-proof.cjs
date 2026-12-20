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
  store.saveProject(dir, project);
  store.writeDoc(dir, doc.id, 'docs', '<h1>Previous heading</h1><p>Fixture body</p>');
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
    const page = await app.firstWindow(); page.setDefaultTimeout(8000);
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
    assert.equal(fs.readFileSync(path.join(dir, 'project.json'), 'utf8'), projectBefore);
    await proof.getByRole('button', {name:/Mergi la document|Go to document/}).first().click();
    await dlg.waitFor({ state: 'hidden' });
    await page.locator('.pane .ProseMirror').first().waitFor();
    console.log('Electron Compile: proof, stale-option invalidation, navigation and no fixture writes verified.');
  } finally {
    await app.evaluate(({app})=>{setTimeout(()=>app.exit(0),500);}).catch(()=>{});
    await app.close().catch(()=>{});
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
