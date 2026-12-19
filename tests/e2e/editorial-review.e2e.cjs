// Real Electron, with a temporary profile, lock directory, and synthetic book only.
// Build the integrated app first, then run with PNEUMA_ELECTRON_BIN if needed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron } = require('playwright');
const store = require('../../lib/store.cjs');

const root = path.resolve(__dirname, '../..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pneuma-editorial-e2e-'));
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
fs.writeFileSync(path.join(launcher, 'package.json'), JSON.stringify({ name: 'pneuma-editorial-fixture', main: 'main.cjs' }));
// Electron on Windows can resolve RoamingAppData via the OS regardless of APPDATA.
// Set it before requiring the real main process, which captures its lock path.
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
const book = store.createProject(dir, 'Editorial E2E', 'blank');
const a = store.newNode('text', 'Primul capitol de probă');
const b = store.newNode('text', 'Al doilea capitol de probă');
book.tree.find(n => n.root === 'draft').children = [a, b];
store.saveProject(dir, book);
const anchor = 'Atenția întrerupe răspunsul grăbit.';
const anchorEdited = 'Atenția schimbă răspunsul grăbit.';
const unchanged = 'Acest paragraf se păstrează la restaurare.';
const previous = 'Înainte, răspunsul avea altă direcție.';
const current = 'După editare, răspunsul are o direcție diferită.';
const initialA = '<p>' + anchor + '</p><p>Paragraf independent.</p>';
const bTail = Array.from({ length: 60 }, (_, i) => '<p>Reper de lectură ' + i + '. ' + 'Text de probă pentru linii multiple. '.repeat(5) + '</p>').join('');
const initialB = '<p>' + previous + '</p><p>' + unchanged + '</p>' + bTail;
const externalB = '<p>' + current + '</p><p>' + unchanged + '</p>' + bTail;
const write = (node, html) => store.writeDoc(dir, node.id, 'docs', html);
write(a, initialA);
write(b, initialB);

async function eventually(fn, label, timeout = 12000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await fn()) return;
    await new Promise(resolve => setTimeout(resolve, 75));
  }
  assert.fail('Timed out: ' + label);
}
async function selectParagraph(page, editor, value) {
  const paragraph = editor.locator('p').filter({ hasText: value });
  assert.equal(await paragraph.count(), 1, 'Expected one selectable fixture paragraph');
  await paragraph.evaluate(element => {
    element.closest('.ProseMirror').focus({ preventScroll: true });
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(element);
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  });
  assert.equal(await page.evaluate(() => window.getSelection().toString()), value, 'text selected in editor');
}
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
    await page.setViewportSize({ width: 1024, height: 740 });
    const paths = await app.evaluate(({ app }) => [app.getPath('userData'), app.getPath('appData')]);
    assert.deepEqual(paths.map(x => path.resolve(x)), [profile, appData], 'Unsafe test profile or lock directory');
    if (process.argv.includes('--preflight')) {
      await page.getByRole('button', { name: /deschide un proiect pneuma/i }).waitFor({ timeout: 15000 });
      console.log('PASS isolated Electron profile, lock path, and app launch');
      return;
    }
    await app.evaluate(({ dialog }, fixture) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [fixture] });
    }, dir);
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.getByRole('button', { name: /deschide un proiect pneuma/i }).click({ timeout: 15000 });
    const binder = node => page.locator('.binder [data-node-id="' + node.id + '"]');
    const editor = page.locator('.pane .ProseMirror').first();
    await binder(a).click();
    await editor.getByText(anchor, { exact: true }).waitFor();

    const changesToggle = page.locator('[data-editorial-panel=changes]');
    await changesToggle.click();
    const changes = page.locator('[data-reading-changes-panel]');
    await changes.waitFor();
    await changes.locator('[data-reading-changes-mark]').click();
    await changes.locator('[data-reading-changes-status]').filter({ hasText: /Am salvat reperul de lectur|Reading checkpoint saved/ }).waitFor();
    const item = changes.locator('[data-reading-changes-document="' + b.id + '"]');
    assert.equal(await item.count(), 0, 'Baseline reported a change before any external edit');
    write(b, externalB);
    await item.waitFor({ timeout: 15000 });
    const passage = item.locator('[data-reading-changes-passage]').first();
    await passage.waitFor();
    assert.match(await passage.locator('[data-reading-changes-before]').innerText(), new RegExp(previous));
    assert.match(await passage.locator('[data-reading-changes-after]').innerText(), new RegExp(current));
    await passage.locator('[data-reading-changes-open]').click();
    const navigated = editor.getByText(current, { exact: true });
    await navigated.waitFor({ state: 'visible' });
    const inspector = page.locator('[data-focus-pane=inspector]');
    await inspector.waitFor({ state: 'hidden' });
    assert((await navigated.boundingBox()).width > 120, 'Review squeezed the editor to an unreadable width');
    const inspectorToggle = page.locator('[data-tb=inspector]');
    await inspectorToggle.click();
    await inspector.waitFor({ state: 'visible' });
    await changes.waitFor({ state: 'hidden' });
    await navigated.waitFor({ state: 'visible' });

    await page.setViewportSize({ width: 1400, height: 800 });
    await changesToggle.click();
    await changes.waitFor({ state: 'visible' });
    await inspector.waitFor({ state: 'visible' });
    await navigated.waitFor({ state: 'visible' });
    await page.setViewportSize({ width: 1024, height: 740 });
    await inspector.waitFor({ state: 'hidden' });
    await navigated.waitFor({ state: 'visible' });
    console.log('PASS review keeps editor visible at 1024px, Inspector can take the side slot, all panes at 1400px');
    await passage.locator('[data-reading-changes-restore]').click();
    await passage.locator('[data-reading-changes-confirm]').click();
    await editor.getByText(previous, { exact: true }).waitFor();
    await eventually(() => {
      const html = store.readDoc(dir, b.id);
      return html.includes(previous) && html.includes(unchanged) && !html.includes(current);
    }, 'restore persists only the fixture passage');
    assert.equal(store.readDoc(dir, a.id), initialA, 'Restore rewrote an unrelated document');
    const savedSnapshot = fs.readdirSync(path.join(dir,'snapshots',b.id))
      .filter(n => n.endsWith('.json')).map(n => JSON.parse(fs.readFileSync(path.join(dir,'snapshots',b.id,n),'utf8')));
    assert(savedSnapshot.some(entry => String(entry.html ?? '').includes(current)), 'Missing pre-restore snapshot');
    const beforeRejected = store.readDoc(dir,b.id);
    // Electron opens the real path; Windows TEMP may carry an 8.3 alias (RUNNER~1).
    const openedDir = fs.realpathSync.native(dir);
    const staleRestore = await page.evaluate(async ({ dir, id, stale, next }) =>
      window.api.restoreReviewedPassage(dir,id,stale,next),
      { dir: openedDir, id:b.id, stale:externalB, next:initialA });
    assert.deepEqual(staleRestore, {ok:false, reason:'changed'});
    assert.equal(store.readDoc(dir,b.id),beforeRejected,'A stale review attempt overwrote the document');
    console.log('PASS Changes: baseline, external diff, precise navigation, snapshot and confirmed restore; stale preview denied');

    await binder(a).click();
    await editor.getByText(anchor, { exact: true }).waitFor();
    await page.locator('[data-editorial-panel=audit]').click();
    const audit = page.getByTestId('passage-audit-panel');
    await audit.waitFor();
    await audit.locator('summary').click();
    await page.locator('[data-editorial-review-drawer=audit]').waitFor();
    const marker = editor.locator('[data-audit-passage]');
    await selectParagraph(page, editor, anchor);
    const note = 'Arată condiția care oprește repetarea.';
    await audit.getByLabel('Observație', { exact: true }).fill(note);
    await audit.getByRole('button', { name: 'Adaugă observația', exact: true }).click();
    const list = audit.getByRole('list', { name: 'Observații' });
    await list.getByText(note, { exact: true }).waitFor();
    await marker.filter({ hasText: anchor }).waitFor();
    await list.getByText(/Deschisă$/).waitFor();
    await audit.locator('[data-review-queue-filter=closed]').click();
    assert.equal(await list.getByText(note, { exact: true }).count(), 0, 'Closed filter displayed open work');
    await audit.locator('[data-review-queue-filter=open]').click();
    await list.locator('[data-review-queue-state=open]').getByText(note, { exact: true }).waitFor();
    await audit.locator('[data-review-queue-filter=all]').click();
    await list.getByRole('button', { name: 'Corectată', exact: true }).click();
    await eventually(() => list.getByRole('button', { name: 'Corectată', exact: true }).isDisabled(), 'review state persisted');
    await eventually(() => store.loadProject(dir).passageAudit?.some(row =>
      row.docId === a.id && row.quote === anchor && row.note === note && row.decision === 'corrected'), 'audit review saved to fixture');

    write(a, initialA.replace('Paragraf independent.', 'Paragraf independent editat din exterior.'));
    await editor.getByText('Paragraf independent editat din exterior.', { exact: true }).waitFor({ timeout: 15000 });
    await list.getByRole('button', { name: 'Mergi la pasaj', exact: true }).click();
    assert.equal(await list.getByText(/De reverificat:/).count(), 0, 'Unrelated edit made the observation stale');
    await eventually(() => list.getByRole('button', { name: 'Corectată', exact: true }).isDisabled(), 'review state persisted');
    await list.getByRole('button', { name: 'Redeschide', exact: true }).click();
    await marker.filter({ hasText: anchor }).waitFor();

    write(a, initialA.replace(anchor, anchorEdited));
    await editor.getByText(anchorEdited, { exact: true }).waitFor({ timeout: 15000 });
    await list.getByText(/De reverificat: pasajul s-a schimbat sau lipsește$/).waitFor();
    await marker.waitFor({ state: 'detached' });
    await audit.locator('[data-review-queue-filter=recheck]').click();
    await list.locator('[data-review-queue-state=recheck]').getByText(note, { exact: true }).waitFor();
    assert(await list.getByRole('button', { name: 'Mergi la pasaj', exact: true }).isDisabled(), 'Stale passage was navigable');
    await list.getByText(note, { exact: true }).waitFor();
    await selectParagraph(page, editor, anchorEdited);
    await list.getByRole('button', { name: 'Leagă de selecția curentă', exact: true }).click();
    await audit.locator('[data-review-queue-filter=all]').click();
    await eventually(async () => await list.getByText(/De reverificat:/).count() === 0, 'observation reattached to current passage');
    await marker.filter({ hasText: anchorEdited }).waitFor();
    await eventually(() => store.loadProject(dir).passageAudit?.some(row =>
      row.docId === a.id && row.quote === anchorEdited && row.previousAnchor?.quote === anchor), 'reattachment and old anchor persisted');
    await list.getByRole('button', { name: 'Mergi la pasaj', exact: true }).click();
    await audit.locator('[data-review-queue-return]').click();
    await audit.locator('[data-review-queue-return]').waitFor({ state: 'hidden' });
    await page.locator('[data-editorial-panel=audit]').click();
    await binder(b).click();
    await editor.getByText(unchanged, { exact: true }).waitFor();
    await page.locator('[data-editorial-panel=audit]').click();
    const landmark = editor.getByText(/^Reper de lectură 28\./);
    await audit.getByRole('button', { name: /Mergi la pasaj/ }).waitFor();
    await landmark.evaluate(el => el.scrollIntoView({ block: 'center' }));
    const paneOffset = () => landmark.evaluate(el => el.getBoundingClientRect().top - el.closest('.pane').getBoundingClientRect().top);
    const readingY = await paneOffset();
    await audit.getByRole('button', { name: /Mergi la pasaj/ }).click();
    await editor.getByText(anchorEdited, { exact: true }).waitFor();
    await audit.locator('[data-review-queue-return]').click();
    await editor.getByText(unchanged, { exact: true }).waitFor();
    await eventually(() => paneOffset().then(y => Math.abs(y - readingY) < 3), 'returned to initial reading paragraph');
    assert.equal(errors.length, 0, errors.join('\n'));
    console.log('PASS Audit: anchored observation, review, staleness scoped to passage, and reattachment');
  } finally {
    if (app) await app.close().catch(() => {});
    // Keep the temporary fixture on disk for diagnostics; never remove user data.
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
