// Real Electron, with a temporary profile, lock directory, and synthetic book only.
// Build the integrated app first, then run with PNEUMA_ELECTRON_BIN if needed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron } = require('playwright');
const store = require('../../lib/store.cjs');

const root = path.resolve(__dirname, '../..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pneuma-reading-lenses-e2e-'));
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
fs.writeFileSync(path.join(launcher, 'package.json'), JSON.stringify({ name: 'pneuma-reading-lenses-fixture', main: 'main.cjs' }));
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
store.writeDoc(dir, a.id, 'docs', '<p>I see the book. It is here.</p><p>She said: \u201eReplica fixture.\u201d Then she left.</p>');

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
  const item = walk(global.__fixtureMenu?.items).find(i => i.id === id || i.id?.startsWith('scoped:' + id + ':') || i.label === id);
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
    const original = store.readDoc(dir, a.id);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await eventually(async () => (await menu(app))[0]?.items.some(x => x.id?.startsWith('scoped:fileOpenProject:')), 'Home native File');
    await nextOpen(app, dir);
    await invoke(app, 'fileOpenProject');
    const editor = page.locator('.ProseMirror').first();
    await editor.getByText('I see the book. It is here.', { exact: true }).waitFor();
    await eventually(async () => (await menu(app)).some(x => x.label === 'Vizualizare'), 'native View menu');
    const view = (await menu(app)).find(x => x.label === 'Vizualizare');
    const reading = view.items.find(x => x.label === 'Lectur\u0103');
    assert(reading, 'Reading submenu missing');
    for (const id of ['dialogueFocus', 'linguisticFocus']) {
      assert(!view.items.some(x => x.id === id), 'Duplicate top-level entry: ' + id);
      assert.equal(reading.items.filter(x => x.id === id).length, 1, 'Expected one entry: ' + id);
    }
    assert(!reading.items.some(x => /focus lingvistic:|limba pentru focus/iu.test(x.label)), 'Duplicated POS settings in menu');
    await editor.locator('p').first().click();
    await invoke(app, 'Estompeaz\u0103 textul din jurul dialogului');
    await editor.locator('.faded').getByText(/I see the book/).or(editor.locator('.faded').filter({ hasText: /I see the book/ })).first().waitFor();
    assert.equal(await editor.locator('.faded').filter({ hasText: /Replica fixture/ }).count(), 0, 'Quote was faded');
    await invoke(app, 'dialogueFocus');
    const dialog = page.getByRole('dialog', { name: 'Fragmente \u00eentre ghilimele' });
    await dialog.locator('.snippet button').filter({ hasText: /Replica fixture/ }).waitFor();
    assert(!(await dialog.locator('.snippet').allTextContents()).some(t => t.includes('I see the book')));
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await invoke(app, 'Estompeaz\u0103 textul din jurul dialogului');
    await eventually(async () => await editor.locator('.faded').count() === 0, 'no dimming after toggling the dialogue lens off');

    await invoke(app, 'Eviden\u021biaz\u0103 paragraful curent');
    await editor.locator('p').first().click();
    await editor.locator('p.current-paragraph').waitFor();
    assert.equal(await editor.locator('.faded').count(), 0, 'Paragraph highlighting dimmed other text');
    await invoke(app, 'Eviden\u021biaz\u0103 linia curent\u0103');
    await editor.locator('p').first().click();
    await page.locator('.current-line-overlay:visible').first().waitFor();
    assert(await editor.locator('p.current-paragraph').count(), 'Line highlight displaced the paragraph highlight');

    await invoke(app, 'linguisticFocus');
    const panel = page.locator('.linguistic-focus-panel');
    await panel.getByText(/identificate aproximativ/).waitFor();
    assert.equal(await panel.locator('input[value=dialogue]').count(), 0);
    await panel.locator('select').first().selectOption('en');
    await panel.locator('input[value=pron]').check();
    await editor.locator('.pos-focus').getByText(/^I$/).or(editor.locator('.pos-focus').filter({hasText:/^I$/})).first().waitFor();
    await panel.locator('.fp-close').click();
    await panel.waitFor({ state: 'hidden' });
    assert(await editor.locator('.pos-focus').count(), 'Closing controls disabled the active marking');
    await invoke(app, 'linguisticFocus');
    await panel.locator('input[value=""]').check();
    await eventually(async () => await editor.locator('.pos-focus').count() === 0, 'explicit Off removes marking');
    assert.equal(store.readDoc(dir, a.id), original, 'A presentation lens changed the manuscript');
    assert.deepEqual(errors, []);
    console.log('PASS native Reading routes and renderer effects: dialogue/list, paragraph/line, POS and file unchanged');
  } finally { if (app) await app.close().catch(() => {}); }
})().catch(error => { console.error(error); process.exitCode = 1; });
