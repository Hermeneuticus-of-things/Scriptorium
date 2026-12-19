// Real Electron, with a temporary profile, lock directory, and synthetic book only.
// Build the integrated app first, then run with PNEUMA_ELECTRON_BIN if needed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron } = require('playwright');
const store = require('../../lib/store.cjs');

const root = path.resolve(__dirname, '../..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pneuma-file-menu-e2e-'));
const profile = path.join(base, 'profile');
const appData = path.join(base, 'appData');
const dir = path.join(base, 'Editorial.scribner');
for (const d of [profile, appData]) fs.mkdirSync(d);
fs.writeFileSync(path.join(profile, 'settings.json'), JSON.stringify({
  recent: [], language: 'ro', reopenLastProject: false, checkUpdates: false,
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
  require(${JSON.stringify(path.join(root, 'electron', 'main.cjs'))});
`);
const p = store.createProject(dir, 'File workflow fixture', 'blank');
const a = store.newNode('text', 'First fixture document');
p.tree.find(n => n.root === 'draft').children = [a];
store.saveProject(dir, p);
store.writeDoc(dir, a.id, 'docs', '<p>Original fixture body.</p>');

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
    const env = { ...process.env, APPDATA: appData, LOCALAPPDATA: appData };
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
    const live = await menu(app);
    assert.deepEqual(live.slice(0, 3).map(x => x.label), ['Fi\u0219ier', 'Proiect', 'Program']);
    const direct = live[0].items.filter(x => ['save', 'saveAs', 'compile'].includes(x.id));
    assert.deepEqual(direct.map(x => [x.id, x.submenu]), [['save', false], ['saveAs', false], ['compile', false]]);
    assert(live[0].items.some(x => x.items?.some(y => y.id === 'convertScrivProject')));
    assert(live[0].items.some(x => x.items?.some(y => y.label === 'File workflow fixture' && !y.enabled)));
    await editor.click();
    await page.keyboard.press('End');
    await page.keyboard.type(' Saved from File.');
    await invoke(app, 'save');
    await eventually(() => store.readDoc(dir, a.id).includes('Saved from File.'), 'saved fixture body');

    await invoke(app, 'wordFrequency');
    const stats = page.getByRole('dialog', { name: 'Statistici' });
    await stats.locator('[data-stats=manuscript]').waitFor();
    await stats.getByRole('tab', { name: /Frecven/ }).waitFor();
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
    await input.press('Enter');
    await eventually(async () => (await page.evaluate(() => window.api.getSettings())).recent[0]?.title === 'New from File', 'new project created');
    assert.deepEqual(errors, []);
    console.log('PASS native File first: home and editor, real recent projects, Open, Save, Save As with writable isolated copy, actual HTML Compile, New cancel/create');
  } finally { if (app) await app.close().catch(() => {}); }
})().catch(error => { console.error(error); process.exitCode = 1; });
