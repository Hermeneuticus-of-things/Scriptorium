'use strict';
const { app, BrowserWindow, Menu, ipcMain, dialog, safeStorage, shell, clipboard, net, nativeImage, nativeTheme } = require('electron');
const { Worker } = require('worker_threads');
const fs = require('fs');
const path = require('path');
const store = require('../lib/store.cjs');
const aiRules = require('../lib/aiRules.cjs');
const aiAudit = require('../lib/aiAudit.cjs');
const { loadHtml } = require('../lib/loadHtml.cjs');
const teamStore = require('../lib/teamStore.cjs');
const { importScriv } = require('../lib/scrivImport.cjs');
const compile = require('../lib/compile.cjs');
const scriptExport = require('../lib/scriptExport.cjs');
const editorPackage = require('../lib/editorPackage.cjs');
const ai = require('../lib/ai.cjs');
const aiRuns = require('../lib/aiRuns.cjs');
const aiProviders = require('../lib/aiProviders.cjs');
const aiKeys = require('../lib/aiKeys.cjs');
const services = require('../lib/services.cjs');
const translate = require('../lib/translate.cjs');
const googleAuth = require('../lib/googleAuth.cjs');
const synonyms = require('../lib/synonyms.cjs');
const notebookLm = require('../lib/notebookLm.cjs');
const backup = require('../lib/backup.cjs');
const history = require('../lib/history.cjs');
const { listTemplates } = require('../lib/templates.cjs');
const { fileToHtml, splitHtml } = require('../lib/docxImport.cjs');
const bundle = require('../lib/bundle.cjs');
const projectWatch = require('../lib/projectWatch.cjs');
const snapshotSearch = require('../lib/snapshotSearch.cjs');
const projectInstanceLock = require('../lib/projectInstanceLock.cjs');
const installationInfo = require('../lib/installationInfo.cjs');

let profileRoot;
try {
  profileRoot = require('./profileRoot.cjs')(app);
} catch {
  dialog.showErrorBox('Pneuma Sofer', 'Dosarul AppData al profilului nu este disponibil. Verifică profilul Windows înainte de a redeschide aplicația.');
  process.exit(1);
}

// Portable build: keep settings next to the .exe instead of %APPDATA%.
// The data folder name stays "Scribner" after the rename to "Pneuma Sofer" so existing users keep
// their settings and safeStorage-encrypted API keys (the userData path, not the brand, lives here).
if (process.env.PORTABLE_EXECUTABLE_DIR) {
  app.setPath('userData', path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'Scribner-data'));
} else {
  // The default userData is %APPDATA%/<app name> ("Pneuma Sofer"). Redirect it to the old "Scribner"
  // folder so existing settings + keys survive the rename — but ONLY when nothing overrode the path
  // (e.g. Electron's --user-data-dir in the E2E tests), i.e. the default is still the app name.
  const ud = app.getPath('userData');
  if (path.basename(ud) === app.getName()) {
    app.setPath('userData', path.join(path.dirname(ud), 'Scribner'));
  }
}

const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
// Only directories the user opened through a dialog (or recents) are writable from the renderer.
const openedDirs = new Set();
// Projects touched this session; backed up on quit and on the optional timer.
const dirtyDirs = new Set();
let backupTimer = null;

const BACKUP_DEFAULTS = { backupOnClose: true, backupEveryMin: 0, backupKeep: backup.DEFAULT_KEEP, backupDir: '', backupOnOpen: false, backupOnSave: false, backupDateName: true, backupZip: true };
// Backup on manual save (Ctrl+S): at most once a minute per project.
const saveBackupDue = backup.makeSaveThrottle(60 * 1000);

function backupSettings() {
  return { ...BACKUP_DEFAULTS, ...readSettings() };
}
// Program backup settings resolved for one project (Project Settings > Backup: exclude / override).
function projectBackupSettings(dir, s = backupSettings()) {
  return backup.resolveBackupSettings(backup.readProjectBackup(dir), s);
}

let backupRunning = null;
let backupWorker = null;
let backupJobSeq = 0;
const backupJobs = new Map();

function ensureBackupWorker() {
  if (backupWorker) return backupWorker;
  backupWorker = new Worker(path.join(__dirname, 'backupWorker.cjs'));
  backupWorker.on('message', (message) => {
    const job = backupJobs.get(message.id);
    if (!job) return;
    backupJobs.delete(message.id);
    if (message.ok) job.resolve(message.value);
    else {
      const error = new Error(message.error?.message || 'Operația de backup a eșuat.');
      if (message.error?.code) error.code = message.error.code;
      job.reject(error);
    }
  });
  backupWorker.on('error', (error) => {
    for (const job of backupJobs.values()) job.reject(error);
    backupJobs.clear();
    backupWorker = null;
  });
  backupWorker.on('exit', (code) => {
    if (code !== 0 && backupJobs.size) {
      const error = new Error(`Workerul de backup s-a oprit (${code}).`);
      for (const job of backupJobs.values()) job.reject(error);
      backupJobs.clear();
    }
    backupWorker = null;
  });
  return backupWorker;
}

function runBackupJob(operation, ...args) {
  const worker = ensureBackupWorker();
  return new Promise((resolve, reject) => {
    const id = ++backupJobSeq;
    backupJobs.set(id, { resolve, reject });
    worker.postMessage({ id, operation, args });
  });
}

function stopBackupWorker() {
  if (!backupWorker) return;
  const worker = backupWorker;
  backupWorker = null;
  worker.terminate().catch(() => {});
}
// Backs up the touched projects `want(dir, resolvedSettings)` accepts (default: all not excluded).
async function backupAll(want = (_dir, ps) => !ps.backupExcluded) {
  const s = backupSettings();
  if (backupRunning) return backupRunning;
  // Taken first: a project edited during the backup stays marked for the next one.
  // Projects not taken now (excluded, not due yet) stay marked.
  const list = [];
  for (const dir of dirtyDirs) {
    const ps = projectBackupSettings(dir, s);
    if (want(dir, ps)) list.push([dir, ps]);
  }
  for (const [dir] of list) dirtyDirs.delete(dir);
  backupRunning = (async () => {
    for (const [dir, ps] of list) {
      try {
        await runBackupJob('backupProject', dir, ps.backupDir || undefined, ps.backupKeep, backup.backupOptions(ps));
      } catch (err) {
        console.error('Backup eșuat pentru', dir, err);
        dirtyDirs.add(path.resolve(dir));
      }
    }
  })().finally(() => {
    backupRunning = null;
  });
  return backupRunning;
}

// Interval backups: a one-minute tick; each touched project is backed up once its own interval
// (program backupEveryMin, or the project's everyMin when it overrides) has passed since its last
// interval backup (or since the schedule started / settings were saved).
const lastIntervalBackup = new Map();
let intervalStart = Date.now();
function backupTick(now = Date.now()) {
  return backupAll((dir, ps) => {
    if (ps.backupExcluded) return false;
    const key = path.resolve(dir);
    if (!backup.intervalDue(ps.backupEveryMin, lastIntervalBackup.get(key) ?? intervalStart, now)) return false;
    lastIntervalBackup.set(key, now);
    return true;
  });
}
function scheduleBackups() {
  clearInterval(backupTimer);
  intervalStart = Date.now();
  lastIntervalBackup.clear();
  backupTimer = setInterval(() => backupTick().catch((err) => console.error('Backup periodic eșuat', err)), 60 * 1000);
}

const SETTINGS_DEFAULTS = { recent: [], theme: 'system', fontSize: 18, typewriter: false, smartQuotes: true };
function readSettings() {
  let text;
  try {
    text = fs.readFileSync(settingsFile(), 'utf8');
  } catch {
    return { ...SETTINGS_DEFAULTS }; // first start
  }
  try {
    const parsed = JSON.parse(text);
    // Valid JSON that is not a settings object (null, a list, a string) counts as corrupt too.
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
    if (!Array.isArray(parsed.recent)) parsed.recent = [];
    parsed.recent = parsed.recent.filter((r) => r && typeof r.dir === 'string');
    // One-time: the old default page width (42em) was cramped; widen it to the new default once.
    // The marker makes it idempotent and respects a page width the user later sets on purpose.
    if (parsed.pageWidth === 42 && !parsed.pageWidthBumped) {
      parsed.pageWidth = 56;
      parsed.pageWidthBumped = true;
    }
    return parsed;
  } catch {
    // Unreadable: kept aside (never overwritten by defaults) and the last good copy is used.
    try {
      fs.renameSync(settingsFile(), `${settingsFile()}.corrupt-${Date.now()}`);
    } catch {
      /* best effort */
    }
    try {
      const good = JSON.parse(fs.readFileSync(`${settingsFile()}.bak`, 'utf8'));
      if (!good || typeof good !== 'object' || Array.isArray(good)) throw new Error('bad backup');
      if (!Array.isArray(good.recent)) good.recent = [];
      store.writeAtomic(settingsFile(), JSON.stringify(good, null, 2));
      return good;
    } catch {
      return { ...SETTINGS_DEFAULTS };
    }
  }
}

function writeSettings(s) {
  fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
  // Write to a temp file and rename it over the old one, so a crash mid-write never leaves
  // a truncated settings.json (API key and recent projects would be lost).
  store.writeAtomic(settingsFile(), JSON.stringify(s, null, 2));
  try {
    store.writeAtomic(`${settingsFile()}.bak`, JSON.stringify(s, null, 2)); // the last good copy
  } catch {
    /* best effort */
  }
}

// AI provider + per-provider keys (lib/aiKeys.cjs). Keys never leave the main process.
const aiProviderOf = (s) => (aiProviders.PRESETS[s.aiProvider] ? s.aiProvider : aiProviders.DEFAULT_PROVIDER);

function getApiKey(provider) {
  const s = readSettings();
  return aiKeys.getKey(s, provider || aiProviderOf(s), safeStorage);
}

function setApiKey(key, provider) {
  const s = readSettings();
  writeSettings(aiKeys.setKey(s, provider || aiProviderOf(s), key, safeStorage));
}

const OWN_URL_PROVIDERS = new Set(['custom', 'ollama', 'lmstudio']);
/** {provider, model, baseUrl, apiKey}; `override` (unsaved Settings form) wins over saved values. */
function getAiConfig(override = {}) {
  const s = readSettings();
  const provider = aiProviders.PRESETS[override.provider] ? override.provider : aiProviderOf(s);
  const same = provider === aiProviderOf(s);
  const model = override.model !== undefined ? override.model : same ? s.aiModel : '';
  // A stored key only travels to its provider's own address: the URL can be chosen only for the
  // servers that have none (custom, Ollama, LM Studio).
  const ownUrl = OWN_URL_PROVIDERS.has(provider);
  const baseUrl = !ownUrl ? '' : override.baseUrl !== undefined ? override.baseUrl : same ? s.aiBaseUrl : '';
  return { ...aiProviders.resolveConfig({ provider, model, baseUrl }), apiKey: aiKeys.getKey(s, provider, safeStorage) };
}

function migrateAiKeys() {
  const s = readSettings();
  if (aiKeys.needsMigration(s)) writeSettings(aiKeys.migrateKeys(s));
}

function rememberRecent(dir, title) {
  openedDirs.add(path.resolve(dir));
  rememberBase(dir);
  const s = readSettings();
  const pinned = new Set(s.recentPinned || []);
  const list = [{ dir, title }, ...(s.recent || []).filter((r) => r.dir !== dir)];
  // Pinned projects never fall off the list; the rest keep the 10 most recent.
  let free = 10;
  s.recent = list.filter((r) => pinned.has(r.dir) || free-- > 0);
  writeSettings(s);
}

// Multiple project windows: each window shows at most one project and a project
// is open in at most one window (lib/projectWatch.cjs createClaimRegistry).
const liveWindow = (wcId) => BrowserWindow.getAllWindows().find((w) => !w.isDestroyed() && w.webContents.id === wcId && !w.webContents.isCrashed());
const claims = projectWatch.createClaimRegistry({ isAlive: (wcId) => Boolean(liveWindow(wcId)) });
const processClaims = projectInstanceLock.createProjectInstanceLock({
  root: path.join(profileRoot, 'Pneuma Sofer', 'project-locks'),
  version: require('../package.json').version,
  execPath: process.execPath,
});

function sendProjectConflict(sender, owner) {
  if (!sender || sender.isDestroyed()) return;
  sender.send('project:instance-conflict', {
    projectDir: owner?.projectDir || '',
    pid: owner?.pid || null,
    version: owner?.version || '',
    execPath: owner?.execPath || '',
    startedAt: owner?.startedAt || '',
  });
}

// Returns false (and focuses the other window) when the project is open elsewhere.
function claimDir(sender, dir) {
  const res = claims.claim(sender.id, dir);
  if (!res.ok) {
    const other = liveWindow(res.owner);
    if (other) {
      if (other.isMinimized()) other.restore();
      other.focus();
    }
    return false;
  }
  const processResult = processClaims.claim(dir);
  if (!processResult.ok) {
    claims.release(sender.id);
    sendProjectConflict(sender, processResult.owner);
    return false;
  }
  return true;
}

// Frees the window's project (closed, crashed, reloaded, back to start screen).
const editorReads = require('../lib/editorReads.cjs').editorReads();
const liveSessions = new Map();
const snapshotScans = new Map();
const calibrationJobs = new Map();
function releaseWindow(wcId) {
  editorReads.cancel(wcId);
  snapshotScans.delete(wcId);
  calibrationJobs.get(wcId)?.abort();
  calibrationJobs.delete(wcId);
  liveSessions.get(wcId)?.then(s => s.stop()).catch(() => {});
  liveSessions.delete(wcId);
  const dir = claims.release(wcId);
  if (dir) processClaims.release(dir);
  closeWatchers(wcId);
  if (dir && !claims.ownerOf(dir)) {
    bases.delete(dir);
    trackers.delete(dir);
  }
}

// A window that is not the project's owner must not write into it (stale window
// after a crash / reload while another window opened the project).
function assertOwner(sender, dir) {
  const owner = claims.ownerOf(dir);
  if (owner !== null && owner !== sender.id) throw new Error('Proiectul este deschis în altă fereastră.');
}

// Last project.json content each open project's window started from (three-way
// merge base for project:save). Set once per open; see lib/projectWatch.cjs saveMerged.
const bases = new Map();
function rememberBase(dir, force = false) {
  const key = path.resolve(dir);
  if (bases.has(key) && !force) return;
  try {
    bases.set(key, fs.readFileSync(path.join(dir, 'project.json'), 'utf8'));
  } catch {
    bases.delete(key);
  }
}

function assertOpened(dir) {
  if (!openedDirs.has(path.resolve(dir))) throw new Error('Proiectul nu a fost deschis în această sesiune.');
}

// Spell checking in Romanian (+ English) with a context menu of suggestions.
// On Windows and macOS Chromium uses the system spellchecker, so the Romanian
// language pack must be installed in the OS; on Linux the dictionaries download on demand.
const { lookupGroups } = require('../src/lib/lookups.js');

// Fallback ['ro', 'en-US'] (here and in settings:get) must match DEFAULT_SETTINGS.spellLanguages in src/lib/settingsDefaults.js.
function applySpellLanguages(win) {
  const ses = win.webContents.session;
  const langs = (readSettings().spellLanguages || ['ro', 'en-US']).filter((l) => ses.availableSpellCheckerLanguages.length === 0 || ses.availableSpellCheckerLanguages.includes(l));
  try {
    if (langs.length) ses.setSpellCheckerLanguages(langs);
  } catch {
    /* system spellchecker (Windows/macOS) decides the languages */
  }
}
function setupSpelling(win) {
  applySpellLanguages(win);
  // Words ignored for this session ("Ignoră"): no suggestions menu for them.
  const ignored = new Set();
  const lookup = (url) => shell.openExternal(url);
  win.webContents.on('context-menu', async (_e, params) => {
    const items = [];
    const L = services.contextMenuLabels(readSettings().language);
    if (params.misspelledWord && !ignored.has(params.misspelledWord.toLowerCase())) {
      for (const s of params.dictionarySuggestions.slice(0, 6)) items.push({ label: s, click: () => {
        win.webContents.replaceMisspelling(s);
        win.webContents.send('spell:replaced', { from: params.misspelledWord, to: s });
      } });
      if (!params.dictionarySuggestions.length) items.push({ label: L.noSuggestions, enabled: false });
      items.push({ label: L.addToDict(params.misspelledWord), click: () => win.webContents.session.addWordToSpellCheckerDictionary(params.misspelledWord) });
      items.push({ label: L.ignore(params.misspelledWord), click: () => ignored.add(params.misspelledWord.toLowerCase()) });
      items.push({ type: 'separator' });
    }
    // The editor selects the word under the pointer in its own contextmenu handler; Chromium may
    // have filled `params` before that, so read the live selection when params has none.
    let text = (params.selectionText || params.misspelledWord || '').trim();
    if (!text && params.isEditable) {
      text = String((await win.webContents.executeJavaScript('String(getSelection())').catch(() => '')) || '').trim();
      if (win.isDestroyed()) return;
    }
    if (text) {
      const st = readSettings();
      const g = lookupGroups(text, { from: st.translateFrom || 'auto', to: st.translateTo || 'ro', lang: st.language || 'ro' });
      const links = (list) => list.map((l) => ({ label: l.label, click: () => lookup(l.url) }));
      const cmd = (id) => Object.assign(() => { if (!win.isDestroyed()) win.webContents.send('menu:command', id); }, { commandId: id });
      const sv = services.serviceStatus(st, safeStorage);
      const inApp = [
        ...(sv.deepl.configured ? [{ label: L.inAppDeepl, click: cmd('deeplInApp') }] : []),
        ...(sv.googleTranslate.configured ? [{ label: L.inAppGoogle, click: cmd('googleInApp') }] : []),
      ];
      // Decizia autorului: traducerea in-app (API), fără trimitere la site-uri externe.
      if (inApp.length) items.push({ label: L.translate, submenu: inApp });
      if (sv.languagetool.configured) items.push({ label: L.grammar, click: cmd('grammarSel') });
      if (sv.webResearch.configured && g.dict.length) items.push({ label: L.dictionaries, submenu: links(g.dict) });
      if (sv.webResearch.configured) items.push({ label: L.research, submenu: links(g.research) });
      // AI isolation (2026-10-27): AI on selection, „Întreabă AI-ul”, NotebookLM (ask/consult) are
      // reachable only from the top-level AI menu; the right-click menu carries no AI entries.
      items.push({
        label: L.inProject,
        submenu: [
          { label: L.findSel, click: cmd('findSel') },
          { label: L.researchSel, click: cmd('researchSel') },
          { label: L.glossaryAdd, click: cmd('glossaryAdd') },
        ],
      });
      items.push({ type: 'separator' });
    }
    if (params.isEditable) {
      const cmd = (id) => Object.assign(() => { if (!win.isDestroyed()) win.webContents.send('menu:command', id); }, { commandId: id });
      // Read aloud with the built-in voice (Mihai): selection / from the cursor / the whole document.
      items.push({
        label: L.readAloud,
        submenu: [
          ...(text ? [{ label: L.readSel, click: cmd('readSel') }] : []),
          { label: L.readHere, click: cmd('readHere') },
          { label: L.readSentence, click: cmd('readSentence') },
          { label: L.readParagraph, click: cmd('readParagraph') },
          { label: L.readAll, click: cmd('readAll') },
          { label: L.readBook, click: cmd('readBook') },
          { type: 'separator' },
          { label: L.stopRead, click: cmd('stopRead') },
        ],
      });
      // Dictarea (D&TED / motorul încorporat): de la cursor sau peste selecție, ca redarea audio.
      // The renderer exposes a probe so „Oprește dictarea" shows only while dictating.
      const dictating = await win.webContents.executeJavaScript('typeof window.__dictationActive === "function" ? window.__dictationActive() : false').catch(() => false);
      if (win.isDestroyed()) return;
      const dictSub = [
        { label: L.dictHere, click: cmd('dictateHere') },
        ...(text ? [{ label: L.dictSel, click: cmd('dictateSel') }] : []),
      ];
      if (dictating) dictSub.push({ type: 'separator' }, { label: L.dictStop, click: cmd('dictateStop') });
      items.push({ label: L.dictation, submenu: dictSub });
      items.push({
        label: L.extend,
        submenu: [
          { label: L.toSentence, click: cmd('selectSentence') },
          { label: L.toParagraph, click: cmd('selectParagraph') },
        ],
      });
      items.push({ type: 'separator' });
    }
    if (params.isEditable) {
      items.push(
        { label: L.cut, role: 'cut', enabled: params.editFlags.canCut },
        { label: L.copy, role: 'copy', enabled: params.editFlags.canCopy },
        { label: L.paste, role: 'paste', enabled: params.editFlags.canPaste },
        { label: L.pastePlain, role: 'pasteAndMatchStyle', enabled: params.editFlags.canPaste },
        { type: 'separator' },
        { label: L.selectAll, role: 'selectAll' },
        { type: 'separator' },
        { label: L.recheck, click: () => recheckSpelling(win) },
      );
    } else if (params.selectionText) {
      items.push({ label: L.copy, role: 'copy' });
    }
    const ids = []; const collect = (list) => list.forEach((item) => { if (item.click?.commandId) ids.push(item.click.commandId); if (item.submenu) collect(item.submenu); }); collect(items);
    const allowed = await win.webContents.executeJavaScript('window.__commandAvailability ? Object.fromEntries('+JSON.stringify(ids)+'.map(id => [id, window.__commandAvailability(id)])) : {}').catch(() => ({}));
    if (win.isDestroyed()) return;
    const prune = (list) => { const out = []; for (const item of list) { if (item.click?.commandId && allowed[item.click.commandId] !== true) continue; if (item.submenu) { const sub = prune(item.submenu); if (!sub.length) continue; item.submenu = sub; } if (item.type === 'separator' && (!out.length || out[out.length-1].type === 'separator')) continue; out.push(item); } while (out[out.length-1]?.type === 'separator') out.pop(); return out; };
    const visibleItems = prune(items);
    if (visibleItems.length) Menu.buildFromTemplate(visibleItems).popup({ window: win });
  });
}

// "Check document now": Chromium re-checks editable text when spellcheck is toggled.
function recheckSpelling(win) {
  const ses = win.webContents.session;
  try {
    ses.setSpellCheckerEnabled(false);
    ses.setSpellCheckerEnabled(true);
  } catch {
    /* older Electron */
  }
  win.webContents
    .executeJavaScript(
      "document.querySelectorAll('[contenteditable=\"true\"]').forEach((el) => { el.spellcheck = false; setTimeout(() => { el.spellcheck = true; }, 30); }); true",
    )
    .catch(() => {});
}

function createWindow() {
  const offset = BrowserWindow.getAllWindows().filter((w) => w.isVisible()).length * 30; // hidden PDF windows do not count
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    ...(offset ? { x: 80 + offset, y: 60 + offset } : {}),
    title: 'Pneuma Sofer',
    icon: path.join(__dirname, '..', 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      // Chromium's built-in PDF viewer, for the Print Preview dialog (blob: PDF in an iframe).
      plugins: true,
    },
  });
  win.setMenuBarVisibility(false);
  setupSpelling(win);
  const wcId = win.webContents.id;
  win.__allowClose = false;
  win.__closePromptPending = false;
  win.on('close', (event) => {
    if (win.__allowClose || quitting) return;
    event.preventDefault();
    if (win.__closePromptPending) return;
    win.__closePromptPending = true;
    win.webContents.send('window:close-request');
  });
  win.on('closed', () => releaseWindow(wcId));
  // A crashed or reloaded renderer has lost its project: free it for other windows.
  win.webContents.on('render-process-gone', () => releaseWindow(wcId));
  win.webContents.on('did-navigate', () => {
    releaseWindow(wcId);
    win.setMenu(null); // the reloaded page sends its own menu; the old one pointed at the old project
    const st = appMenus.get(wcId);
    if (st) { clearTimeout(st.timer); st.pending = null; st.open = 0; st.menu = null; st.sig = ''; }
  });
  // The window only ever shows the app: a link or a dropped file must not load another page,
  // which would get window.api. Web links open in the browser instead.
  const guard = (e, url) => {
    if (isAppUrl(url)) return;
    e.preventDefault();
    if (/^https?:/i.test(url)) shell.openExternal(url);
  };
  win.webContents.on('will-navigate', guard);
  win.webContents.on('will-frame-navigate', (e) => e.isMainFrame === false || guard(e, e.url));
  win.webContents.on('will-redirect', guard);
  const allowPanel = require('./panelWindow.cjs').panelWindows(win, isAppUrl);
  win.webContents.setWindowOpenHandler(({ url, frameName }) => {
    const panel = allowPanel({url, frameName});
    if (panel) return panel;
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  if (process.env.VITE_DEV_SERVER_URL) win.loadURL(process.env.VITE_DEV_SERVER_URL);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  return win;
}

handle('window:close-response', (e, choice) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (!win) return false;
  win.__closePromptPending = false;
  if (choice === 'close') {
    win.__allowClose = true;
    win.close();
  }
  return true;
});

// The window closed its project (back to the start screen): free it for other windows.
handle('project:release', (e) => {
  releaseWindow(e.sender.id);
  return true;
});
// What's New (PS-HELP-001 §19): CHANGELOG.md din aplicație, pentru tab-ul „Noutăți" din Help.
handle('app:changelog', () => {
  try {
    return fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8');
  } catch {
    return '';
  }
});
handle('app:instanceInfo', () => {
  const current = installationInfo.currentInstallation({ app, packageVersion: require('../package.json').version });
  const installations = installationInfo.describeInstallations({
    current,
    installations: installationInfo.listKnownInstallations({ currentExe: process.execPath }),
  });
  return { current, installations, projectLockDir: path.join(profileRoot, 'Pneuma Sofer', 'project-locks') };
});
handle('window:fullScreen', (e, on) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (!win) return false;
  win.setFullScreen(on === undefined ? !win.isFullScreen() : Boolean(on));
  return win.isFullScreen();
});
// Composition on a chosen monitor (Options > Appearance > Composition): list the displays,
// move the window onto display `index` and go full screen there.
handle('window:displays', () => {
  const { screen } = require('electron');
  const primary = screen.getPrimaryDisplay().id;
  return screen.getAllDisplays().map((d, i) => ({ index: i, label: d.label || '', width: d.size.width, height: d.size.height, primary: d.id === primary }));
});
handle('window:compositionDisplay', (e, index) => {
  const { screen } = require('electron');
  const win = BrowserWindow.fromWebContents(e.sender);
  const d = screen.getAllDisplays()[Number(index)];
  if (!win || !d) return false;
  if (win.isFullScreen()) win.setFullScreen(false);
  win.setBounds({ x: d.workArea.x, y: d.workArea.y, width: d.workArea.width, height: d.workArea.height });
  win.setFullScreen(true);
  return true;
});
handle('spell:recheck', (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (win) recheckSpelling(win);
  return true;
});

handle('window:new', () => {
  createWindow();
  return true;
});

// Address of the app's own page (dev server or dist/index.html).
function isAppUrl(url) {
  const u = String(url || '');
  if (process.env.VITE_DEV_SERVER_URL) return u.startsWith(process.env.VITE_DEV_SERVER_URL);
  return u.startsWith('file:') && decodeURIComponent(u).replace(/\\/g, '/').includes('/dist/index.html');
}

// Record slow synchronous IPC only. Never log arguments, project paths or content.
const slowCalls = [];
let writingTiming = false;
async function recordStall(channel, ms) {
  slowCalls.push({ at: new Date().toISOString(), channel, ms });
  if (slowCalls.length > 50) slowCalls.shift();
  if (writingTiming) return;
  writingTiming = true;
  try {
    await fs.promises.writeFile(path.join(app.getPath('userData'), 'slow-ipc.json'), JSON.stringify(slowCalls));
  } catch { /* diagnostics must not interrupt editing */ }
  finally { writingTiming = false; }
}

function handle(channel, fn) {
  ipcMain.handle(channel, async (event, ...args) => {
    // Only the app's own page may call the main process (never a page a link navigated to).
    const from = event.senderFrame && event.senderFrame.url;
    if (from && !isAppUrl(from)) return { ok: false, error: 'Cerere refuzată: pagina nu aparține programului.' };
    try {
      const start = performance.now();
      let result;
      try { result = fn(event, ...args); }
      finally {
        const ms = Math.round(performance.now() - start);
        if (ms >= 250) void recordStall(channel, ms);
      }
      return { ok: true, value: await result };
    } catch (err) {
      if (process.env.PNEUMA_PERF_DIAG) console.error('[perf-diag]', channel, err.stack || err);
      return { ok: false, error: channel.startsWith('ai:') || channel === 'rag:ask' || channel === 'rag:chat' ? ai.friendlyError(err, readSettings().language) : err.message || String(err) };
    }
  });
}

handle('settings:get', () => {
  const s = readSettings();
  const b = backupSettings();
  // Every saved preference goes back to the window (language, autosave, replacements…), except
  // the secrets, which stay in this process.
  const SECRET = new Set(['apiKeys', 'apiKeyEnc', 'apiKeyPlain', 'services', 'accounts']);
  const plain = Object.fromEntries(Object.entries(s).filter(([k]) => !SECRET.has(k) && !/(apikey|secret|token|password)/i.test(k)));
  return {
    ...plain,
    // `missing`: the Home screen marks recents whose folder is gone (moved, deleted, drive unplugged).
    recent: (s.recent || []).map((r) => (r && r.dir && !fs.existsSync(path.join(r.dir, 'project.json')) ? { ...r, missing: true } : r)),
    theme: s.theme,
    fontSize: s.fontSize,
    typewriter: s.typewriter,
    compBg: s.compBg || '',
    compWidth: s.compWidth || 40,
    compPaper: s.compPaper !== false,
    compFade: s.compFade || 100,
    spellLanguages: s.spellLanguages || ['ro', 'en-US'],
    smartQuotes: s.smartQuotes !== false,
    aiEnabled: s.aiEnabled !== false,
    shortcuts: s.shortcuts || {},
    layouts: s.layouts || [],
    backupOnClose: b.backupOnClose,
    backupOnOpen: Boolean(b.backupOnOpen),
    backupOnSave: Boolean(b.backupOnSave),
    backupDateName: b.backupDateName !== false,
    backupZip: b.backupZip !== false,
    backupEveryMin: b.backupEveryMin,
    backupKeep: b.backupKeep,
    backupDir: b.backupDir,
    backupToDir: s.backupToDir || '',
    aiProvider: aiProviderOf(s),
    aiModel: s.aiModel || '',
    aiBaseUrl: s.aiBaseUrl || '',
    aiLabel: aiProviders.providerLabel(aiProviderOf(s)),
    notebookLmUrl: s.notebookLmUrl || '',
    notebookLmNotebook: s.notebookLmNotebook || '',
    notebookLmServer: s.notebookLmServer || '',
    // Only flags reach the renderer, never keys.
    hasKeys: aiKeys.keyFlags(s, safeStorage),
    // Current provider is usable: it has a key, or (local / custom servers) needs none.
    hasApiKey: Boolean(getApiKey()) || !aiProviders.PRESETS[aiProviderOf(s)].needsKey,
  };
});
handle('settings:set', (_e, patch) => {
  // apiKey: key for patch.aiProvider (or the current provider); apiKeys: {provider: key|''}.
  // Keys are stripped from the patch and only stored encrypted.
  const { apiKey, apiKeys, apiKeyEnc, apiKeyPlain, hasKeys, hasApiKey, ...rest } = patch || {};
  if (rest.aiProvider !== undefined && !aiProviders.PRESETS[rest.aiProvider]) delete rest.aiProvider;
  if (rest.notebookLmUrl !== undefined) rest.notebookLmUrl = String(rest.notebookLmUrl || '').trim();
  const cur = readSettings();
  // Recent projects: the window may only remove entries (Home → clear list), never add a folder,
  // which would make it count as opened. The backup folder comes only from its folder dialog.
  if (rest.recent !== undefined) rest.recent = (Array.isArray(rest.recent) ? rest.recent : []).filter((r) => r && (cur.recent || []).some((c) => c.dir === r.dir));
  if (rest.backupDir !== undefined && rest.backupDir && rest.backupDir !== cur.backupDir && rest.backupDir !== chosenBackupDir) delete rest.backupDir;
  if (rest.notebookLmNotebook !== undefined) rest.notebookLmNotebook = String(rest.notebookLmNotebook || '').trim();
  if (rest.notebookLmServer !== undefined) rest.notebookLmServer = String(rest.notebookLmServer || '').trim();
  writeSettings({ ...readSettings(), ...rest });
  // A new spelling language takes effect now in every window, not at the next start.
  if (rest.spellLanguages !== undefined) for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) applySpellLanguages(w);
  if (apiKeys && typeof apiKeys === 'object') {
    for (const [p, k] of Object.entries(apiKeys)) if (aiProviders.PRESETS[p] && typeof k === 'string') setApiKey(k, p);
  }
  if (apiKey !== undefined) setApiKey(apiKey, rest.aiProvider);
  scheduleBackups();
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send('services:changed');
  return true;
});
handle('settings:chooseBackupDir', async (e) => {
  const res = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
    title: 'Folder pentru backup-uri',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (!res.canceled) chosenBackupDir = res.filePaths[0];
  return res.canceled ? null : res.filePaths[0];
});
// Open the effective backup folder in the OS file manager: the custom backup dir if set,
// otherwise the current project's default backup folder. Created first so opening never fails.
handle('settings:openBackupFolder', async (_e, dir) => {
  const s = backupSettings();
  const target = backup.effectiveBackupDir(s.backupDir, dir);
  if (!target) return { ok: false };
  try { fs.mkdirSync(target, { recursive: true }); } catch { /* opening still attempted */ }
  const err = await shell.openPath(target);
  return { ok: !err, dir: target, error: err || undefined };
});
let chosenBackupDir = null;
handle('templates:list', () => listTemplates());

handle('project:new', async (e, title, templateId, format) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const res = await dialog.showOpenDialog(win, { title: 'Alege folderul în care se creează proiectul', properties: ['openDirectory', 'createDirectory'] });
  if (res.canceled) return null;
  const dir = store.projectDirFor(res.filePaths[0], title);
  const project = store.createProject(dir, title, templateId, format);
  releaseWindow(e.sender.id);
  claimDir(e.sender, dir);
  rememberRecent(dir, title);
  return { dir, project };
});

handle('project:open', async (e, dirArg) => {
  let dir = dirArg;
  if (process.env.PNEUMA_PERF_DIAG) console.error('[perf-diag:open] dirArg=', typeof dirArg, JSON.stringify(dirArg)?.slice(0, 80));
  if (!dir) {
    const res = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
      title: 'Deschide un proiect Pneuma Sofer (dosarul .scribner)',
      properties: ['openDirectory'],
    });
    if (process.env.PNEUMA_PERF_DIAG) {
      const util = require('util');
      console.error('[perf-diag:open] res=', util.inspect(res, { depth: 2, breakLength: 200 }).slice(0, 400));
    }
    if (res.canceled) return null;
    dir = res.filePaths[0];
  } else if (!(readSettings().recent || []).some((r) => r.dir === dir)) {
    throw new Error('Proiectul nu este în lista recentă.');
  }
  // One spelling per folder (a link or another letter case is the same project): two windows
  // must not both write into it.
  try {
    dir = fs.realpathSync.native(dir);
  } catch {
    /* missing: the open below reports it */
  }
  const processOwner = processClaims.ownerOf(dir);
  // A previous instance can exit during an update without releasing its record.
  // Leave reclamation to claimDir, which checks ownership again before writing.
  if (processOwner && processOwner.pid !== process.pid && projectInstanceLock.ownerAlive(processOwner)) {
    sendProjectConflict(e.sender, processOwner);
    return null;
  }
  // Already open in another window: focus it and leave this one as it is.
  const owner = claims.ownerOf(dir);
  if (owner !== null && owner !== e.sender.id) {
    claimDir(e.sender, dir); // focuses the owner window
    return null;
  }
  // Load before claiming: a missing / broken project must not move this window's claim.
  store.checkProjectDir(dir, readSettings().language);
  const project = store.loadProject(dir);
  const reopening = claims.dirOf(e.sender.id) === path.resolve(dir);
  if (!reopening) releaseWindow(e.sender.id);
  if (!claimDir(e.sender, dir)) return null;
  rememberRecent(dir, project.title);
  if (!reopening) runBackupJob('backupOnOpen', dir, projectBackupSettings(dir)).catch((err) => console.error('Backup la deschidere eșuat', err));
  return { dir, project };
});

// Re-read project.json after an external change (no backup, no recent-list update).
// The merge base stays where it is: the next save merges against it.
handle('audit:adaptive', (e, dir, op, options) => {
  assertOpened(dir);
  assertOwner(e.sender, dir);
  if (claims.dirOf(e.sender.id) !== path.resolve(dir)) throw Error('Inactive project');
  if (op === 'saveProfile') return require('../lib/auditPreferences.cjs').save(dir, options);
  const { audit } = require('../lib/adaptiveAudit.cjs');
  if (op !== 'resolve') return audit(dir, op, options);
  const id = e.sender.id;
  const job = new AbortController();
  calibrationJobs.get(id)?.abort();
  calibrationJobs.set(id, job);
  return audit(dir, op, options, job.signal).finally(() => {
    if (calibrationJobs.get(id) === job) calibrationJobs.delete(id);
  });
});
handle('project:reload', (e, dir) => {
  assertOpened(dir);
  assertOwner(e.sender, dir);
  store.loadProject(dir); // creates missing sub-folders, as before
  return projectWatch.reloadWithBase(dir, bases);
});
handle('project:syncConflicts', (e, dir) => {
  assertOpened(dir);
  return projectWatch.syncConflicts(dir);
});

// Single-file project bundle (.json) for sync with the web/PWA build.
handle('project:exportBundle', async (e, dir) => {
  assertOpened(dir);
  const data = bundle.exportBundle(dir);
  const res = await dialog.showSaveDialog(BrowserWindow.fromWebContents(e.sender), {
    title: 'Exportă proiectul ca pachet (pentru web / mobil)',
    defaultPath: `${data.project.title || 'Proiect'}.scribner.json`,
    filters: [{ name: 'Pachet Pneuma Sofer', extensions: ['json'] }],
  });
  if (res.canceled) return null;
  fs.writeFileSync(res.filePath, JSON.stringify(data));
  return res.filePath;
});
handle('project:importBundle', async (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const src = await dialog.showOpenDialog(win, {
    title: 'Importă un pachet de proiect',
    properties: ['openFile'],
    filters: [{ name: 'Pachet Pneuma Sofer', extensions: ['json'] }],
  });
  if (src.canceled) return null;
  const data = JSON.parse(fs.readFileSync(src.filePaths[0], 'utf8'));
  bundle.validateBundle(data);
  const dest = await dialog.showOpenDialog(win, { title: 'Unde salvez proiectul?', properties: ['openDirectory', 'createDirectory'] });
  if (dest.canceled) return null;
  const result = bundle.importBundle(data, dest.filePaths[0]);
  releaseWindow(e.sender.id);
  claimDir(e.sender, result.dir);
  rememberRecent(result.dir, result.project.title);
  return result;
});

handle('project:save', (e, dir, project) => {
  assertOpened(dir);
  assertOwner(e.sender, dir);
  const key = path.resolve(dir);
  const res = projectWatch.saveMerged(dir, project, bases.get(key), { noteWrite: noteSelfWrite });
  // After a merge the window still holds its own version: keep the old base so its next
  // save merges again, and tell it to reload the merged project.
  if (!res.merged) bases.set(key, res.raw);
  else if (!e.sender.isDestroyed()) e.sender.send('project:changed', { dir, files: ['project.json'], merged: true });
  dirtyDirs.add(path.resolve(dir));
  return true;
});

// T4 (S3-A.DOC.21 / audit ch. 6–7): „Copiază selecția în…" — ALT proiect. Ținta trebuie să
// fie deschisă în sesiune sau recentă (regula de scriere din main.cjs:50) sau aleasă prin
// dialog (io:pickProjectDir). Structura se clonează cu id-uri noi; docs/notes se copiază.
const { selectionForCopy, insertIntoTree } = require('../lib/copyIntoProject.cjs');
handle('project:pickDir', async (e) => {
  const res = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
    title: 'Alege proiectul țintă (folder .scribner)',
    properties: ['openDirectory'],
  });
  if (res.canceled || !res.filePaths[0]) return null;
  const dirPicked = res.filePaths[0];
  try { store.loadProject(dirPicked, { readOnly: true }); } catch { throw new Error('Folderul ales nu e un proiect Pneuma Sofer.'); }
  return dirPicked;
});
handle('project:copyInto', (e, dir, targetDir, ids) => {
  assertOpened(dir);
  const target = path.resolve(targetDir || '');
  if (target === path.resolve(dir)) throw new Error('Ținta e același proiect.');
  const opened = openedDirs.has(target);
  const recent = readSettings().recent || [];
  const allowed = opened || recent.some((r) => path.resolve(r.dir) === target) || recent.some((r) => path.resolve(r.dir) === target + '.scribner');
  if (!allowed) throw new Error('Proiectul țintă trebuie deschis, recent, sau ales prin dialog.');
  const srcProj = store.loadProject(dir, { readOnly: true });
  const sel = selectionForCopy(srcProj.tree, ids || []);
  if (!sel) return { count: 0, files: 0 };
  const targetProj = store.loadProject(target);
  const before = JSON.stringify(targetProj.tree);
  insertIntoTree(targetProj.tree, sel.nodes);
  let files = 0;
  for (const [fromId, toId] of sel.pairs) {
    for (const kind of ['docs', 'notes']) {
      const srcFile = path.join(dir, kind, fromId + '.html');
      if (!fs.existsSync(srcFile)) continue;
      fs.mkdirSync(path.join(target, kind), { recursive: true });
      fs.copyFileSync(srcFile, path.join(target, kind, toId + '.html'));
      if (kind === 'docs') files += 1;
    }
    // snapshots: copiem istoricul, dacă există
    const srcSnaps = path.join(dir, 'snapshots', fromId);
    if (fs.existsSync(srcSnaps)) {
      const dst = path.join(target, 'snapshots', toId);
      fs.mkdirSync(dst, { recursive: true });
      for (const f of fs.readdirSync(srcSnaps)) fs.copyFileSync(path.join(srcSnaps, f), path.join(dst, f));
    }
  }
  store.saveProject(target, targetProj);
  if (JSON.stringify(targetProj.tree) === before) return { count: 0, files: 0 };
  return { count: sel.nodes.length, files, target };
});
handle('doc:read', async (_e, dir, id, kind) => {
  assertOpened(dir);
  kind = kind === 'notes' ? 'notes' : 'docs';
  const html = await editorReads.load(_e.sender.id, dir, id, kind);
  assertOpened(dir);
  assertOwner(_e.sender, dir);
  // The version the window was given counts as known: a later autosave that overwrites exactly
  // this text must not be mistaken for the destruction of an outside edit (doc:write below).
  noteSelfWrite(path.join(dir, kind, `${id}.html`), html);
  return html;
});
// Passive Inspector: no document content, no flush, no new Live session.
const visibleRevisions = new WeakMap();
handle('editorial:exchange', (e,dir,change) => {
  assertOpened(dir);
  assertOwner(e.sender,dir);
  if (claims.dirOf(e.sender.id)!==dir || claims.ownerOf(dir)!==e.sender.id ||
      e.senderFrame!==e.sender.mainFrame || !isAppUrl(e.sender.getURL())) throw Error('Active project required');
  return require('../lib/editorialExchange.cjs').exchange(dir,change);
});
handle('editorial:visible', (e,dir,result) => {
  assertOpened(dir);
  assertOwner(e.sender,dir);
  visibleRevisions.delete(e.sender);
  if (!result?.id) return null;
  const win = BrowserWindow.fromWebContents(e.sender);
  const visible = Boolean(win?.isVisible() && !win.isMinimized());
  const diskSha = require('node:crypto').createHash('sha256').update(store.readDoc(dir,result.id)).digest('hex');
  const {rendererAck,createAckCache} = require('../lib/renderAck.cjs');
  const ack = rendererAck({id:result.id},result,diskSha,visible);
  const cache = createAckCache();
  cache.put(ack);
  visibleRevisions.set(e.sender,{dir,cache});
  return {id:result.id, state:ack.state, diskSha, rendererDocSha:ack.rendererDocSha, at:new Date().toISOString()};
});
handle('editorial:status', async (e, dir, id) => {
  assertOpened(dir); assertOwner(e.sender, dir);
  const status = require('../lib/editorialStatus.cjs').readEditorialStatus(dir, id);
  if (!status.eligible || !status.savedSha) return status;
  const win = BrowserWindow.fromWebContents(e.sender);
  const visible = !!win && win.isVisible() && !win.isMinimized();
  let ack = null;
  if (visible) {
    const session = liveSessions.get(e.sender.id);
    if (session) {
      try { ack = (await session).getAck?.(id,status.savedSha) || null; } catch { /* pending */ }
    }
  }
  const current = visibleRevisions.get(e.sender);
  if (current?.dir === dir) ack = current.cache.get(id,status.savedSha,visible);
  return { ...status, rendererAck: ack };
});

handle('doc:write', (e, dir, id, kind, html) => {
  assertOpened(dir);
  assertOwner(e.sender, dir);
  kind = kind === 'notes' ? 'notes' : 'docs';
  // Serialize the normal editor write with agent passage and batch changes.
  return store.withProjectLock(dir, () => {
    const file = path.join(dir, kind, `${id}.html`);
    // An outside version (agent via MCP, sync client) may have landed since the window last wrote
    // or read this document, inside the race window where the watcher cannot report it: this save
    // would destroy it silently. Keep a copy first — the autosave itself then proceeds untouched.
    const lost = projectWatch.lostExternalContent(trackerFor(dir), file, html);
    if (lost !== null) {
      try {
        store.backupFile(dir, `${id}.html`, lost);
        console.warn(`[pneuma] ${kind}/${id}.html: o versiune externă era pe disc și a fost păstrată în snapshots/_backup înainte de salvare.`);
      } catch {
        /* best effort: the save must not be blocked by the backup */
      }
    }
    noteSelfWrite(file, html);
    store.writeDoc(dir, id, kind, html);
    dirtyDirs.add(path.resolve(dir));
    return true;
  });
});

// A passage review restore is a compare-before-write operation, unlike an autosave.
// Save a native snapshot before the splice is written. Never restore into another project,
// a non-manuscript document or a body whose bytes have changed since the preview.
handle('doc:restoreReviewedPassage', (e, dir, id, expectedHtml, nextHtml) => {
  assertOpened(dir);
  assertOwner(e.sender, dir);
  if (typeof expectedHtml !== 'string' || typeof nextHtml !== 'string'
      || expectedHtml.length > 10_000_000 || nextHtml.length > 10_000_000) {
    return { ok: false, reason: 'invalid' };
  }
  return store.withProjectLock(dir, () => {
    const p = store.loadProject(dir, { readOnly: true });
    const draft = p.tree.find(node => node.root === 'draft');
    const node = draft && store.findNode(draft.children, id);
    if (!node || node.type !== 'text' || node.locked) return { ok: false, reason: 'locked' };
    if (store.readDoc(dir, id, 'docs') !== expectedHtml) return { ok: false, reason: 'changed' };
    if (expectedHtml === nextHtml) return { ok: false, reason: 'invalid' };
    const snapshot = store.takeSnapshot(dir, id, readSettings().language === 'en'
      ? 'Before restoring a reviewed passage' : 'Înainte de restaurarea pasajului');
    store.writeDoc(dir, id, 'docs', nextHtml);
    noteSelfWrite(path.join(dir, 'docs', id + '.html'), nextHtml);
    dirtyDirs.add(path.resolve(dir));
    return { ok: true, snapshot };
  });
});
// MCP: the command an AI agent client uses to start the Pneuma Sofer MCP server for
// the open project. Packaged builds run the server with Electron's own Node.
handle('mcp:info', (_e, dir) => {
  assertOpened(dir);
  assertOwner(_e.sender,dir);
  const mc = require('../lib/mcpConfig.cjs');
  const entry = app.isPackaged ? mcpEntry({projects:[dir],readOnly:true}) : { command:'node',args:[path.join(__dirname,'..','mcp','server.mjs'),'--project',dir,'--read-only'] };
  return { claudeCode: mc.claudeCodeCommand(entry), desktopJson: JSON.stringify({ mcpServers: { pneuma: entry } }, null, 2) };
});

// Reload the open project when files change outside the app (an AI agent via MCP,
// a sync client). Writes made by the app itself are recognised by content
// (lib/projectWatch.cjs createChangeTracker).
const trackers = new Map(); // resolved dir -> change tracker (shared by save paths and the watcher)
const watchers = new Map(); // `${webContentsId}|${dir}` -> fs.FSWatcher (one per window)
function closeWatchers(wcId) {
  for (const [k, w] of watchers) {
    if (k.startsWith(`${wcId}|`)) {
      try {
        w.close();
      } catch {
        /* already closed */
      }
      watchers.delete(k);
    }
  }
}
function trackerFor(dir, onFlush = () => {}) {
  const key = path.resolve(dir);
  let t = trackers.get(key);
  if (!t) {
    const target = { onFlush };
    t = projectWatch.createChangeTracker({ dir: key, onFlush: (files) => target.onFlush(files) });
    t.target = target;
    trackers.set(key, t);
  }
  return t;
}
// content: the exact text written (recommended); without it a 2 s window is used.
function noteSelfWrite(file, content) {
  editorReads.changed(file);
  const abs = path.resolve(file);
  const projectDir = [...trackers.keys()].find((d) => abs.startsWith(d + path.sep));
  trackerFor(projectDir || (path.basename(abs) === 'project.json' ? path.dirname(abs) : path.dirname(path.dirname(abs)))).noteWrite(abs, content);
}
function watchProject(dir, webContents) {
  const wkey = `${webContents.id}|${path.resolve(dir)}`;
  if (watchers.has(wkey)) return;
  // A window watches only its current project.
  closeWatchers(webContents.id);
  const tracker = trackerFor(dir);
  tracker.target.onFlush = (files) => {
    if (!webContents.isDestroyed()) webContents.send('project:changed', { dir, files });
  };
  try {
    const w = fs.watch(dir, { recursive: true }, (_event, rel) => tracker.handle(rel));
    // The folder went away (NAS offline, network drive or sync folder disconnected): tell the window
    // and watch again once it is back, instead of silently never reporting changes again.
    w.on('error', () => {
      closeWatchers(webContents.id);
      if (!webContents.isDestroyed()) webContents.send('project:changed', { dir, files: [], offline: true });
      const retry = setInterval(() => {
        if (webContents.isDestroyed() || claims.dirOf(webContents.id) !== path.resolve(dir)) return clearInterval(retry);
        if (!fs.existsSync(path.join(dir, 'project.json'))) return undefined;
        clearInterval(retry);
        watchProject(dir, webContents);
        // Whatever changed meanwhile is read again.
        webContents.send('project:changed', { dir, files: ['project.json'], online: true });
        return undefined;
      }, 5000);
    });
    watchers.set(wkey, w);
  } catch {
    /* recursive watch unsupported: external changes appear on reopen */
  }
}
handle('project:watch', (e, dir) => {
  assertOpened(dir);
  assertOwner(e.sender, dir);
  // Projects opened through paths that don't claim (Save As, New from template) are claimed here.
  if (claims.dirOf(e.sender.id) !== path.resolve(dir)) {
    releaseWindow(e.sender.id);
    claimDir(e.sender, dir);
  }
  watchProject(dir, e.sender);
  return true;
});

// Add images, PDFs, audio, video or any file to the Research folder (copied into media/).
handle('media:add', async (e, dir) => {
  assertOpened(dir);
  const res = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
    title: 'Adaugă fișiere în Cercetare',
    properties: ['openFile', 'multiSelections'],
  });
  if (res.canceled) return [];
  return res.filePaths.map((src) => {
    const id = store.newId();
    const ext = path.extname(src).slice(1) || 'bin';
    noteSelfWrite(path.join(dir, 'media', `${id}.${ext.toLowerCase()}`));
    const file = store.writeMedia(dir, id, ext, fs.readFileSync(src));
    return { id, title: path.basename(src).replace(/\.[^.]+$/, ''), media: { file, mime: store.mimeFor(file), name: path.basename(src) } };
  });
});

// Files dropped on the binder from the system: the renderer sends the bytes (no paths cross IPC).
const MAX_DROP_BYTES = 200 * 1024 * 1024;
handle('media:addData', (_e, dir, name, bytes) => {
  assertOpened(dir);
  const data = Buffer.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []));
  if (!data.length) throw new Error('Fișier gol.');
  if (data.length > MAX_DROP_BYTES) throw new Error('Fișierul este prea mare.');
  const base = path.basename(String(name || 'fisier'));
  const id = store.newId();
  const ext = path.extname(base).slice(1) || 'bin';
  noteSelfWrite(path.join(dir, 'media', `${id}.${ext.toLowerCase()}`));
  const file = store.writeMedia(dir, id, ext, data);
  return { id, title: base.replace(/\.[^.]+$/, '') || base, media: { file, mime: store.mimeFor(file), name: base } };
});

// Research > Archive a web page: an offline copy (images embedded) saved as media/<id>.html.
handle('research:archiveWeb', async (_e, dir, url) => {
  assertOpened(dir);
  const { importWebPage, buildWebArchive } = require('../lib/importers.cjs');
  const page = await importWebPage(url, { saveMedia: ({ name }) => ({ id: '', file: '', mime: '', name }) });
  const html = buildWebArchive({ title: page.title, url, html: page.html });
  const id = store.newId();
  noteSelfWrite(path.join(dir, 'media', `${id}.html`));
  const file = store.writeMedia(dir, id, 'html', Buffer.from(html, 'utf8'));
  const title = page.title || url;
  return { id, title, media: { file, mime: 'text/html', name: `${title}.html`, source: url } };
});

// Error log for Help → Report a problem (logs/errors.jsonl in userData, rotated).
const errorLog = require('../lib/errorLog.cjs');
const errorLogFile = () => path.join(app.getPath('userData'), 'logs', 'errors.jsonl');
function logAppError(info) {
  try {
    const entry = errorLog.appendEntry(errorLogFile(), errorLog.makeEntry({ version: app.getVersion(), ...info }));
    for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send('app:error', entry);
    return entry;
  } catch (err) {
    console.error('Jurnalul de erori nu poate fi scris', err);
    return null;
  }
}
process.on('uncaughtException', (error) => {
  console.error(error);
  logAppError({ process: 'main', kind: 'uncaughtException', error });
});
process.on('unhandledRejection', (error) => {
  console.error(error);
  logAppError({ process: 'main', kind: 'unhandledRejection', error });
});
app.on('render-process-gone', (_e, _wc, d) => logAppError({ process: 'renderer', kind: 'render-process-gone', message: `Fereastra s-a oprit: ${d.reason} (cod ${d.exitCode})` }));
app.on('child-process-gone', (_e, d) => {
  if (d.reason !== 'clean-exit') logAppError({ process: d.type, kind: 'child-process-gone', message: `${d.type}${d.name ? ' ' + d.name : ''}: ${d.reason} (cod ${d.exitCode})` });
});
handle('errors:get', () => ({
  entries: errorLog.readEntries(errorLogFile()),
  env: {
    appVersion: app.getVersion(),
    os: `${process.platform} ${require('os').release()}`,
    arch: process.arch,
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    home: require('os').homedir(),
    user: (() => { try { return require('os').userInfo().username; } catch { return ''; } })(),
    projectDirs: (readSettings().recent || []).map((r) => (typeof r === 'string' ? r : r && r.dir)).filter(Boolean),
  },
}));
handle('errors:clear', () => errorLog.clear(errorLogFile()));
handle('errors:log', (_e, info = {}) => {
  logAppError({ process: 'renderer', kind: String(info.kind || 'error').slice(0, 40), message: String(info.message || '').slice(0, 1000), stack: String(info.stack || '').slice(0, 4000) });
  return true;
});
handle('app:copyText', (_e, text) => {
  clipboard.writeText(String(text || ''));
  return true;
});
require('./ioHandlers.cjs')({ handle, dialog, BrowserWindow, store, assertOpened, rememberRecent, noteSelfWrite });
require('./v04Handlers.cjs')({ handle, dialog, BrowserWindow, store, assertOpened, noteSelfWrite });
require('./ragHandlers.cjs')({ handle, store, assertOpened, getSettings: readSettings, getApiKey, getAiConfig, ai, noteSelfWrite, showOpenDialog: (e, o) => dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), o) });
const pickedAudio = new Set();
const whisper = require('./whisperHandlers.cjs')({ handle, app, net, assertOpened, store, pickedAudio, getSettings: readSettings, dtedFound: () => Boolean(require('../lib/dted.cjs').locate({ custom: readSettings().dtedPath || '' })) });
require('./dtedHandlers.cjs')({
  handle,
  assertOpened,
  getSettings: readSettings,
  setSettings: (patch) => writeSettings({ ...readSettings(), ...patch }),
  fetchImpl: net.fetch,
  notifyAll: (ev) => BrowserWindow.getAllWindows().forEach((w) => { try { if (!w.isDestroyed()) w.webContents.send('dted:event', ev); } catch { /* window closed */ } }),
  app,
  pickedAudio,
  showOpenDialog: (e, o) => dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), o),
});
require('./v10Handlers.cjs')({ handle, getSettings: readSettings, getApiKey, getAiConfig, assertOpened, app, store });
require('./updateHandlers.cjs')({ handle, app, net, shell, BrowserWindow, getSettings: readSettings, setSettings: (patch) => writeSettings({ ...readSettings(), ...patch }), githubToken: () => services.getService(readSettings(), 'github', safeStorage).token || process.env.SCRIBNER_GITHUB_TOKEN || '' });
require('./smallWindowHandlers.cjs')({ handle, app, BrowserWindow, globalShortcut: require('electron').globalShortcut, dialog, shell, claims, assertOpened, isAppUrl, preload: path.join(__dirname, 'preload.cjs'), appPage: { url: process.env.VITE_DEV_SERVER_URL || '', file: path.join(__dirname, '..', 'dist', 'index.html') }, getSettings: readSettings, setSettings: (patch) => writeSettings({ ...readSettings(), ...patch }) });
require('./notebookHandlers.cjs')({ handle, getSettings: readSettings, assertOpened, app });
require('./speechHandlers.cjs')({ handle, getSettings: readSettings, net, safeStorage, app });

// Native application menu built from the renderer's command registry. Accelerators
// are shown but not registered: the renderer handles keys, so a shortcut never fires twice.
// Menu items the window does itself (clipboard, window size); anything else goes to the renderer.
const NATIVE_ROLES = new Set(['cut', 'copy', 'paste', 'pasteAndMatchStyle', 'minimize', 'togglefullscreen']);

// Small monochrome native menu marks. Keep labels and accessible names unchanged.
const menuGlyphs = {
  passageAudit:    ['            ',' xxxxxxxxxx ',' x        x ',' x xxxxx  x ',' x        x ',' x xxxx   x ',' x        x ',' xxx xxxxxx ','   xx       ','   x        ','            ','            '],
  speech:          ['            ','    xx      ','   x x      ',' xxx x  x   ',' x   x   x  ',' x   x x x  ',' x   x x x  ',' xxx x   x  ','   x x  x   ','    xx      ','            ','            '],
  fileOpenProject: ['            ',' xxxxx      ',' x   xx     ',' xxxxxxxxxx ',' x        x ',' x xxxxxxxx ',' x x     x  ',' x x    x   ',' xxxxxx x   ',' xxxxxxx    ','            ','            '],
  save:            ['            ',' xxxxxxxxx  ',' x x   x x  ',' x x   x x  ',' x xxxxx x  ',' x       x  ',' x xxxxx x  ',' x x   x x  ',' x x   x x  ',' x xxxxx x  ',' xxxxxxxxx  ','            '],
  compile:         ['            ',' xxxxxx     ',' x    xx    ',' x    xxx   ',' x xx   x   ',' x xxxxx x  ',' x      xx  ',' x xx   xx  ',' xxxxxxxx   ','     xxx    ','            ','            '],
  exportFiles:     ['            ','     x      ','     xx     ',' xxxxxx x   ','      xx    ','     x      ',' x        x ',' x        x ',' x        x ',' xxxxxxxxxx ','            ','            '],
};
const menuIconCache = new Map();
function projectMenuIcon(item) {
  if (process.platform !== 'win32') return {};
  const name = item.commandId || item.id;
  const shape = menuGlyphs[name];
  if (!shape) return {};
  const dark = nativeTheme.shouldUseDarkColors;
  const key = name + ':' + dark;
  if (!menuIconCache.has(key)) {
    const data = Buffer.alloc(16 * 16 * 4);
    const color = dark ? 227 : 65;
    shape.forEach((row, y) => [...row].forEach((value, x) => {
      if (value !== 'x') return;
      const at = ((y + 2) * 16 + x + 2) * 4;
      data[at] = color; data[at + 1] = color; data[at + 2] = color; data[at + 3] = 255;
    }));
    menuIconCache.set(key, nativeImage.createFromBitmap(data, { width: 16, height: 16 }));
  }
  return { icon: menuIconCache.get(key) };
}

function buildAppMenu(win, spec) {
  const items = (list) =>
    list.map((it) =>
      it === '-'
        ? { type: 'separator' }
        : Array.isArray(it.items)
        ? { label: it.label, submenu: items(it.items) }
        : it.role === 'toggleMaximize'
        ? { label: it.label, click: () => win && !win.isDestroyed() && (win.isMaximized() ? win.unmaximize() : win.maximize()) }
        : it.role && NATIVE_ROLES.has(it.role)
        ? { label: it.label, role: it.role, enabled: !it.disabled, accelerator: it.key ? it.key.replace('Ctrl', 'CmdOrCtrl') : undefined, registerAccelerator: false }
        : {
            id: typeof it.id === 'string' ? it.id : (it.id?.id || it.id?.commandId),
            label: it.label,
            ...projectMenuIcon(it),
            ...(typeof it.checked === 'boolean' ? { type: 'checkbox', checked: it.checked } : {}),
            enabled: !it.disabled,
            accelerator: it.key ? it.key.replace('↑', 'Up').replace('↓', 'Down').replace('←', 'Left').replace('→', 'Right').replace('Ctrl', 'CmdOrCtrl') : undefined,
            registerAccelerator: false,
            click: () => win && !win.isDestroyed() && win.webContents.send('menu:command', it.id),
          },
    );
  const template = spec.map(menu => menu.items.length === 1 && menu.items[0]?.commandId === 'programSearch'
    ? items(menu.items)[0]
    : { label: menu.label, submenu: items(menu.items) });
  // The renderer sends its own Help menu (it includes „Despre Pneuma Sofer", the `about` command,
  // which opens the About dialog with credits and licences); developer tools are appended to it.
  const extra = [
    { type: 'separator' },
    { label: 'Instrumente pentru dezvoltatori', role: 'toggleDevTools', accelerator: 'F12' } // Ctrl+Shift+I is the Inspector,
  ];
  const helpMenu = template.find((m, i) => spec[i] && spec[i].items.some((it) => it !== '-' && (it.id === 'help' || it.commandId === 'help')));
  if (helpMenu) helpMenu.submenu.push(...extra);
  else template.push({ label: 'Ajutor', submenu: extra.slice(1) });
  return Menu.buildFromTemplate(template);
}

// Replacing the menu bar (win.setMenu) while one of its popups is open destroys the menu that the
// menu loop is tracking: the popup stops responding, hovering no longer moves to the next menu
// (Vizualizare -> Navigare "freeze"). The renderer resends the spec whenever a checkmark, a
// disabled flag or the binder list changes, which can happen while a menu is open (autosave,
// selection/focus change, background jobs). So: a new spec is only applied when no popup of this
// window's menu is open; while one is open the latest spec waits and is applied after it closes.
// Bursts of specs are coalesced (only the last one is built).
const MENU_APPLY_DELAY = 120; // ms; also covers the close->show gap when hovering to the next menu
const MENU_OPEN_STALE = 60000; // ms; a lost menu-will-close must not block menu updates forever
const appMenus = new Map(); // webContents id -> { open, openedAt, pending, timer }
function appMenuState(win) {
  const id = win.webContents.id;
  let st = appMenus.get(id);
  if (!st) {
    st = { open: 0, openedAt: 0, pending: null, timer: null, menu: null, sig: '' };
    appMenus.set(id, st);
    win.once('closed', () => {
      clearTimeout(st.timer);
      appMenus.delete(id);
    });
  }
  return st;
}
function watchMenuOpen(win, st, menu) {
  for (const item of menu.items) {
    const sub = item.submenu;
    if (!sub) continue;
    sub.on('menu-will-show', () => {
      st.open += 1;
      st.openedAt = Date.now();
      // An in-app popup (format bar Vizualizare, etc.) must not stay open over the editor
      // while the native menu is used.
      if (!win.isDestroyed()) win.webContents.send('menu:nativeOpen');
    });
    sub.on('menu-will-close', () => {
      st.open = Math.max(0, st.open - 1);
      if (st.pending) scheduleAppMenu(win, st);
    });
    watchMenuOpen(win, st, sub);
  }
}
// spec and the built menu share order (the Help extras are appended after the spec's items).
function setMenuEnabled(menuItems, specItems) {
  specItems.forEach((it, i) => {
    const mi = menuItems[i];
    if (!mi || it === '-') return;
    if (Array.isArray(it.items)) {
      if (mi.submenu) setMenuEnabled(mi.submenu.items, it.items);
    } else mi.enabled = !it.disabled;
  });
}
function scheduleAppMenu(win, st) {
  clearTimeout(st.timer);
  st.timer = setTimeout(() => applyAppMenu(win, st), MENU_APPLY_DELAY);
}
function applyAppMenu(win, st) {
  st.timer = null;
  if (win.isDestroyed() || !st.pending) return;
  if (st.open > 0 && Date.now() - st.openedAt < MENU_OPEN_STALE) return; // applied on menu-will-close
  st.open = 0;
  const spec = st.pending;
  st.pending = null;
  if (!spec.length) {
    // Project closed: no menu on Home (the old one pointed at the closed project's handlers).
    st.menu = null;
    st.sig = '';
    win.setMenu(null);
    win.setMenuBarVisibility(false);
    return;
  }
  // Same structure, only enabled/disabled flags changed (selection, focus): update in place,
  // no new menu bar.
  const sig = JSON.stringify(spec, (k, v) => (k === 'disabled' ? undefined : v));
  if (st.menu && sig === st.sig) {
    setMenuEnabled(st.menu.items, spec);
    return;
  }
  const menu = buildAppMenu(win, spec);
  watchMenuOpen(win, st, menu);
  st.menu = menu;
  st.sig = sig;
  win.setMenu(menu);
  win.setMenuBarVisibility(true);
  win.autoHideMenuBar = false;
}
handle('menu:set', (e, spec) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (!win || win.isDestroyed() || !Array.isArray(spec)) return true;
  const st = appMenuState(win);
  st.pending = spec;
  scheduleAppMenu(win, st);
  return true;
});

// Stylesheet import: read only the "styles" list of another project.
handle('styles:readFromProject', async (e) => {
  const res = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
    title: 'Alege proiectul din care imporți stilurile',
    properties: ['openDirectory'],
  });
  if (res.canceled) return null;
  const project = store.loadProject(res.filePaths[0]);
  return Array.isArray(project.styles) ? project.styles : [];
});

handle('media:saveImage', async (e,dir,file) => {
  assertOpened(dir);
  assertOwner(e.sender,dir);
  const {data,mime}=store.readMedia(dir,file);
  if(!mime.startsWith('image/')) throw Error('Imagine invalidă.');
  const ext=path.extname(file).slice(1);
  const res=await dialog.showSaveDialog(BrowserWindow.fromWebContents(e.sender),{
    title:readSettings().language==='en'?'Save image as':'Salvează imaginea ca',
    defaultPath:file,filters:[{name:mime,extensions:[ext]}]
  });
  if(res.canceled || !res.filePath) return null;
  await fs.promises.writeFile(res.filePath,data);
  return res.filePath;
});
handle('media:read', (_e, dir, file) => {
  assertOpened(dir);
  const { data, mime } = store.readMedia(dir, file);
  return `data:${mime};base64,${data.toString('base64')}`;
});

// Open in External Editor: hands the media file to the OS default application.
handle('media:openExternal', async (_e, dir, file) => {
  assertOpened(dir);
  if (!/^[A-Za-z0-9-]+\.[a-z0-9]+$/.test(file)) throw new Error(`Fișier media invalid: ${file}`);
  if (store.mimeFor(file) === 'application/octet-stream') throw new Error(`Tip de fișier care nu se deschide în alt program: ${file}`);
  const err = await shell.openPath(path.join(dir, 'media', file));
  if (err) throw new Error(err);
  return true;
});

// Bookmarks to files outside the project: chosen in a dialog; opened only when the saved project
// lists that exact path as a bookmark (the window cannot open arbitrary paths), never programs.
const RUNNABLE = /\.(exe|bat|cmd|com|msi|scr|ps1|vbs|js|jse|wsf|lnk|sh|command|app|jar|appimage|desktop)$/i;
handle('bookmark:chooseFile', async (e) => {
  const res = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { properties: ['openFile'] });
  if (res.canceled || !res.filePaths[0]) return null;
  const p = res.filePaths[0];
  if (RUNNABLE.test(p)) throw new Error(`Programele nu pot fi semne de carte: ${path.basename(p)}`);
  return { path: p, name: path.basename(p) };
});
handle('bookmark:openFile', async (_e, dir, file) => {
  assertOpened(dir);
  if (typeof file !== 'string' || !path.isAbsolute(file) || RUNNABLE.test(file)) throw new Error('Fișier invalid.');
  const project = store.loadProject(dir, { readOnly: true });
  let listed = (project.bookmarks || []).some((b) => b && b.file === file);
  if (!listed) store.walk(project.tree || [], (n) => { if (!listed && (n.bookmarks || []).some((b) => b && b.file === file)) listed = true; });
  if (!listed) throw new Error('Fișierul nu este printre semnele de carte ale proiectului (salvează proiectul și încearcă din nou).');
  if (!fs.existsSync(file)) throw new Error(`Fișierul nu mai există: ${file}`);
  const err = await shell.openPath(file);
  if (err) throw new Error(err);
  return true;
});

handle('backup:now', async (_e, dir) => {
  assertOpened(dir);
  const s = projectBackupSettings(dir); // manual: works even when excluded; keep from the project override
  return runBackupJob('backupProject', dir, s.backupDir || undefined, s.backupKeep, backup.backupOptions(s));
});
// File > Back Up To…: one backup in a folder chosen in a dialog (remembered as the next default).
handle('backup:to', async (e, dir) => {
  assertOpened(dir);
  const s = projectBackupSettings(dir);
  const res = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
    title: 'Backup în…',
    defaultPath: s.backupToDir || s.backupDir || undefined,
    properties: ['openDirectory', 'createDirectory'],
  });
  if (res.canceled || !res.filePaths[0]) return null;
  writeSettings({ ...readSettings(), backupToDir: res.filePaths[0] });
  return runBackupJob('backupProject', dir, res.filePaths[0], s.backupKeep, backup.backupOptions(s));
});
// Manual save: a backup when "back up on each manual save" is on, throttled to once a minute.
handle('backup:onSave', async (_e, dir) => {
  assertOpened(dir);
  const s = projectBackupSettings(dir);
  if (!s.backupOnSave || s.backupExcluded || !saveBackupDue(dir)) return null;
  return runBackupJob('backupProject', dir, s.backupDir || undefined, s.backupKeep, backup.backupOptions(s));
});
handle('backup:list', (_e, dir) => {
  assertOpened(dir);
  return backup.listBackups(dir, backupSettings().backupDir || undefined);
});
handle('backup:restore', async (_e, dir, file) => {
  assertOpened(dir);
  const allowed = backup.listBackups(dir, backupSettings().backupDir || undefined).some((b) => b.file === file);
  if (!allowed) throw new Error('Backup necunoscut.');
  const target = await runBackupJob('restoreBackup', file, path.dirname(dir));
  const project = store.loadProject(target);
  releaseWindow(_e.sender.id);
  if (!claimDir(_e.sender, target)) throw new Error('Proiectul restaurat este deschis în altă fereastră.');
  rememberRecent(target, project.title);
  return { dir: target, project };
});

handle('history:record', (_e, dir, counts) => {
  assertOpened(dir);
  history.recordHistory(dir, counts);
  return true;
});
handle('history:get', (_e, dir) => {
  assertOpened(dir);
  return history.summarize(history.readHistory(dir));
});

handle('import:file', async (e, mode, separator, opts) => {
  const res = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
    title: 'Importă text',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Text', extensions: ['docx', 'txt', 'md', 'markdown'] }],
  });
  if (res.canceled) return null;
  const parts = [];
  for (const file of res.filePaths) {
    const html = await fileToHtml(file);
    parts.push(...splitHtml(html, mode, separator, path.basename(file).replace(/\.[^.]+$/, ''), { firstLineTitle: Boolean(opts && opts.firstLineTitle) }));
  }
  return parts;
});
// I-EDIT: journal of the author's own changes. Only the window that owns the project writes.
// Team work through a shared folder (src/lib/team.js): log and presence files in <project>/team/.
handle('team:files', (_e, dir) => {
  assertOpened(dir);
  return teamStore.teamFiles(dir);
});
handle('team:write', (e, dir, name, text, opts) => {
  assertOpened(dir);
  assertOwner(e.sender, dir);
  return teamStore.teamWrite(dir, name, text, opts);
});
handle('editorial:appendAuthorJournal', (e, dir, rows) => {
  assertOpened(dir);
  assertOwner(e.sender, dir);
  return store.appendAuthorJournal(dir, rows);
});
handle('snap:take', (e, dir, id, name) => {
  assertOpened(dir);
  assertOwner(e.sender, dir);
  return store.takeSnapshot(dir, id, name);
});
handle('snap:list', (_e, dir, id) => {
  assertOpened(dir);
  return store.listSnapshots(dir, id);
});

handle('import:scriv', async (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  // The .scrivx file inside the project (on Windows a .scriv project is a folder: open it and pick
  // its .scrivx). importScriv takes either the file or the folder.
  const src = await dialog.showOpenDialog(win, { title: 'Alege proiectul .scriv (fișierul .scrivx din el)', properties: ['openFile'], filters: [{ name: 'Proiect .scriv', extensions: ['scrivx'] }] });
  if (src.canceled) return null;
  const { dir: source } = require('../lib/scrivImport.cjs').scrivProject(src.filePaths[0]);
  const en = readSettings().language === 'en';
  if (!['Data','Docs'].some(name=>fs.statSync(path.join(source,'Files',name),{throwIfNoEntry:false})?.isDirectory())) {
    const { response } = await dialog.showMessageBox(win, {
      type:'warning', defaultId:0, cancelId:0,
      buttons: en ? ['Cancel','Import structure only'] : ['Anulează','Importă doar structura'],
      message: en ? 'The project text folder is missing.' : 'Lipsește dosarul cu textele proiectului.',
      detail: en ? 'Keep the .scrivx file beside the original Files folder. Continuing imports the outline without the document files.' :
        'Păstrează fișierul .scrivx alături de dosarul original Files. Dacă alegi doar structura, documentele vor fi fără text.'
    });
    if (response !== 1) return null;
  }
  const dest = await dialog.showOpenDialog(win, { title: en ? 'Choose a destination for the new project' : 'Unde salvez proiectul Pneuma Sofer?', properties: ['openDirectory', 'createDirectory'] });
  if (dest.canceled) return null;
  const result = importScriv(src.filePaths[0], dest.filePaths[0]);
  releaseWindow(e.sender.id);
  claimDir(e.sender, result.dir);
  rememberRecent(result.dir, result.project.title);
  return result;
});

handle('compile:export', async (e, dir, project, format, options) => {
  assertOpened(dir);
  options = { ...(options || {}), projectDir: dir }; // media only from the opened project
  const read = compileReader(dir, options);
  const info = compile.OUTPUT_FORMATS[format];
  if (!info) throw new Error(`Format necunoscut: ${format}`);
  const res = await dialog.showSaveDialog(BrowserWindow.fromWebContents(e.sender), {
    title: 'Compilează manuscrisul',
    defaultPath: `${project.title}.${info.ext}`,
    filters: [{ name: info.name, extensions: [info.ext] }],
  });
  if (res.canceled) return null;
  const data = await compile.compile(project, read, format, options, {
    renderPdf: async (html, pdfOpts) => {
      const pdfWin = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });
      try {
        await loadHtml(pdfWin, html);
        return await pdfWin.webContents.printToPDF(pdfOpts);
      } finally {
        pdfWin.destroy();
      }
    },
  });
  fs.writeFileSync(res.filePath, data);
  // "Open after compiling": the file in its default application; otherwise shown in its folder.
  if (options.openAfter && (await shell.openPath(res.filePath)) === '') return res.filePath;
  shell.showItemInFolder(res.filePath);
  return res.filePath;
});

// Compile format as a file (.scribcompile): the renderer builds the JSON, this only saves it.
handle('compile:exportFormat', async (e, fileName, text) => {
  if (typeof text !== 'string' || text.length > 5e6) throw new Error('Format invalid');
  const res = await dialog.showSaveDialog(BrowserWindow.fromWebContents(e.sender), {
    title: 'Exportă formatul de compilare',
    defaultPath: String(fileName || 'format.scribcompile').replace(/[\\/]/g, ' '),
    filters: [{ name: 'Format de compilare', extensions: ['scribcompile'] }],
  });
  if (res.canceled) return null;
  fs.writeFileSync(res.filePath, text, 'utf8');
  return res.filePath;
});

handle('script:export', async (e, format, html, title) => {
  const ext = format === 'fdx' ? 'fdx' : 'fountain';
  const res = await dialog.showSaveDialog(BrowserWindow.fromWebContents(e.sender), {
    title: 'Exportă scenariul',
    defaultPath: `${title || 'Scenariu'}.${ext}`,
    filters: [{ name: ext === 'fdx' ? 'Final Draft' : 'Fountain', extensions: [ext] }],
  });
  if (res.canceled) return null;
  const data = ext === 'fdx' ? scriptExport.htmlToFdx(html, { title }) : scriptExport.htmlToFountain(html, { title });
  fs.writeFileSync(res.filePath, data, 'utf8');
  return res.filePath;
});

handle('editor:package', async (e, dir, project, options = {}) => {
  assertOpened(dir);
  const res = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
    title: 'Unde creez pachetul PENTRU EDITOR?',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (res.canceled || !res.filePaths[0]) return null;
  const pkg = await editorPackage.buildEditorPackage(
    project,
    (id) => store.readDoc(dir, id),
    (id) => store.readDoc(dir, id, 'notes'),
    res.filePaths[0],
    { ...options, settings: readSettings(), readSnapshots: (id) => store.listSnapshots(dir, id) },
  );
  shell.openPath(pkg.dir);
  return pkg;
});

// Snapshot management from the Inspector: rename (title stored in the JSON) and delete.
const snapPath = (dir, id, file) => {
  if (!/^[A-Za-z0-9-]+$/.test(String(id)) || !/^[\w.-]+\.json$/.test(String(file))) throw new Error('Snapshot invalid');
  return path.join(dir, 'snapshots', id, file);
};
handle('snap:counts', async (e, dir) => {
  assertOpened(dir);
  assertOwner(e.sender, dir);
  const id = e.sender.id;
  const scan = Symbol();
  snapshotScans.set(id, scan);
  const active = () => snapshotScans.get(id) === scan;
  try { return await store.snapshotCountsAsync(dir, active); }
  finally { if (active()) snapshotScans.delete(id); }
});
handle('snap:delete', (e, dir, id, file) => {
  assertOpened(dir);
  assertOwner(e.sender, dir);
  fs.unlinkSync(snapPath(dir, id, file));
  return true;
});
handle('snap:rename', (e, dir, id, file, name) => {
  assertOpened(dir);
  assertOwner(e.sender, dir);
  const p = snapPath(dir, id, file);
  const data = JSON.parse(fs.readFileSync(p, 'utf8'));
  data.name = String(name || 'Snapshot');
  fs.writeFileSync(p, JSON.stringify(data));
  return true;
});
// Project Replace → „Include snapshots": rewrites the html of existing snapshots (store validates
// the file name and refuses missing/damaged snapshots — never creates one).
handle('snap:updateHtml', (_e, dir, id, file, html) => {
  assertOpened(dir);
  return store.updateSnapshotHtml(dir, id, file, html);
});

// Snapshots Manager (the whole project): list without html, search in titles/dates/text,
// mass delete of chosen pairs, export of one snapshot through the native save dialog.
handle('snap:listAll', (_e, dir) => {
  assertOpened(dir);
  return store.listAllSnapshots(dir);
});
handle('snap:search', (_e, dir, query, opts) => {
  assertOpened(dir);
  return snapshotSearch.searchSnapshots(dir, String(query || ''), opts || {});
});
handle('snap:deleteMany', (e, dir, items) => {
  assertOpened(dir);
  assertOwner(e.sender, dir);
  return store.deleteSnapshots(dir, items);
});
handle('snap:export', async (e, dir, id, file, docTitle) => {
  assertOpened(dir);
  const data = JSON.parse(fs.readFileSync(snapPath(dir, id, file), 'utf8')); // snapPath validates both
  const safe = (v) => String(v || '').replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Snapshot';
  const res = await dialog.showSaveDialog(BrowserWindow.fromWebContents(e.sender), {
    title: 'Exportă snapshot-ul',
    defaultPath: `${safe(docTitle)} - ${safe(data.name)}.html`,
    filters: [{ name: 'Pagină HTML', extensions: ['html'] }, { name: 'Text simplu', extensions: ['txt'] }],
  });
  if (res.canceled || !res.filePath) return null;
  // The content follows the chosen extension: .txt gets plain text, anything else gets a
  // minimal HTML page (snapshot html is sanitized when the snapshot is taken).
  const body = /\.txt$/i.test(res.filePath)
    ? snapshotSearch.toSearchText(data.html)
    : `<!doctype html>\n<html lang="ro">\n<head>\n<meta charset="utf-8">\n<title>${safe(data.name)}</title>\n</head>\n<body>\n${String(data.html ?? '')}\n</body>\n</html>\n`;
  fs.writeFileSync(res.filePath, body, 'utf8');
  shell.showItemInFolder(res.filePath);
  return res.filePath;
});

// Personal spelling dictionary (Options → Corrections).
handle('spell:listWords', (e) => e.sender.session.listWordsInSpellCheckerDictionary());
handle('spell:removeWord', (e, word) => e.sender.session.removeWordFromSpellCheckerDictionary(String(word)));

function compileReader(dir, options) {
  const kind = options?.selectionContent === 'inspector' ? 'notes' : 'docs';
  return id => store.readDoc(dir, id, kind);
}

handle('compile:titleProof', (_e, dir, project, format, options) => {
  assertOpened(dir);
  return compile.compileTitleProof(project, compileReader(dir, options), format, options);
});

handle('compile:preview', (_e, dir, project, options) => {
  assertOpened(dir);
  return compile.previewHtml(project, compileReader(dir, options), options);
});

const agentAudits = new WeakMap();
handle('ai:run', (_e, payload) => {
  if (readSettings().aiEnabled === false) throw new Error('Funcțiile AI sunt oprite din Setări.');
  if (payload?.action === 'audit_preuma') {
    assertOpened(payload.dir);
    assertOwner(_e.sender, payload.dir);
    let active = agentAudits.get(_e.sender);
    if (active?.dir !== payload.dir) {
      active = {dir:payload.dir, invoke:require('../lib/auditPreuma.cjs').session()};
      agentAudits.set(_e.sender, active);
    }
    if (claims.dirOf(_e.sender.id) !== path.resolve(payload.dir)) throw Error('Inactive project');
    return ai.runAction({action:'audit_preuma'}, () => active.invoke(payload.dir, payload.tool, payload.args));
  }
  // Provider, model and key come only from settings; the renderer can't pick them per call.
  const { provider, model, baseUrl, apiKey, signal: _ignored, onDelta: _no, runId, dir, rules: _r, ...rest } = payload || {};
  // Project AI rules apply to the assistant too (not to 'editorial': I-REP / I-EDIT carry them already).
  if (dir) assertOpened(dir);
  const rules = dir && rest.action !== 'editorial' ? aiRules.readRules(store, dir) : '';
  const timeoutMs = (Number(readSettings().aiTimeoutSec) || 300) * 1000;
  // With a runId the answer is streamed to the window as 'ai:delta' events while it is written.
  const onDelta = runId
    ? (delta) => {
        try { if (!_e.sender.isDestroyed()) _e.sender.send('ai:delta', { runId, delta }); } catch { /* window gone */ }
      }
    : undefined;
  return aiRuns.track(_e.sender.id, async (signal) => {
    const res = await ai.runAction({ ...rest, ...getAiConfig(), rules, signal, onDelta });
    // Provenance (registru de decizii): modelul, acțiunea, hash-ul promptului și al regulilor
    // (pachetul cărții inclus) se înregistrează la fiecare generare, append-only.
    aiAudit.append(dir, {
      actor: 'agent', action: rest.action, model: res.model || String(rest.provider || ''),
      promptHash: aiAudit.sha(String(rest.question || '') + '|' + String(rest.text || '').slice(0, 2000)),
      rulesHash: aiAudit.sha(rules), decision: 'generat',
    });
    return res;
  }, timeoutMs);
});

// Deciziile autorului (acceptat / respins / fraze fixate atinse) intră în același registru;
// restore-ul și respingerea nu șterg nimic — fiecare eveniment e nou.
handle('ai:audit', (_e, { dir, action, decision, note, model } = {}) => {
  if (!dir) throw new Error('Registrul de audit al AI se păstrează în proiect.');
  assertOpened(dir);
  aiAudit.append(dir, { actor: 'autor', action, decision, note, model });
  return true;
});

// Cancels every AI request started by this window (panels and bulk jobs).
handle('ai:cancel', (e) => aiRuns.cancel(e.sender.id));

// "Testează conexiunea": tiny prompt to the provider chosen in the (possibly unsaved) form.
handle('ai:test', async (_e, override = {}) => {
  if (readSettings().aiEnabled === false) throw new Error('Funcțiile AI sunt oprite din Setări.');
  const cfg = getAiConfig({ provider: override.provider, model: override.model, baseUrl: override.baseUrl });
  if (cfg.needsKey && !cfg.apiKey) throw new Error(aiProviders.missingKeyMessage(cfg.provider));
  const started = Date.now();
  const text = await aiProviders.complete({
    ...cfg,
    system: 'Răspunzi foarte scurt.',
    prompt: 'Răspunde doar cu cuvântul: OK',
    maxTokens: 16,
    effort: 'low',
    signal: AbortSignal.timeout(60000),
  });
  return { ok: true, provider: cfg.provider, label: cfg.label, model: cfg.model, reply: String(text || '').slice(0, 200), ms: Date.now() - started };
});

// NotebookLM: no public API for personal accounts, so export sources + open the site.
handle('nlm:export', async (e, dir, options = {}) => {
  assertOpened(dir);
  const res = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
    title: 'Folder pentru sursele NotebookLM',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (res.canceled || !res.filePaths[0]) return null;
  const project = store.loadProject(dir);
  const out = notebookLm.exportNotebookLm({ project, readDoc: (id, kind) => store.readDoc(dir, id, kind), outDir: res.filePaths[0], ...options });
  shell.openPath(out.dir);
  return out;
});
// Web lookups from the renderer (dictionaries, DeepL, research). Only http(s) links leave the app.
handle('app:openLink', async (_e, url) => {
  if (typeof url !== 'string' || !/^https:\/\/[^\s]+$/.test(url) || url.length > 20000) throw new Error('Link invalid.');
  await shell.openExternal(url);
  return true;
});
// Outside services and other accounts (lib/services.cjs). Secrets stay in this process:
// the window gets only which services are set up and the non-secret fields.
handle('services:status', () => {
  const st = services.serviceStatus(readSettings(), safeStorage);
  const { TESTABLE } = require('../lib/serviceTest.cjs');
  for (const id of Object.keys(st)) st[id].testable = TESTABLE.has(id);
  return { services: st, accounts: services.listAccounts(readSettings()) };
});
handle('services:test', async (_e, id) => {
  const { testService } = require('../lib/serviceTest.cjs');
  await testService(id, services.getService(readSettings(), id, safeStorage));
  return { ok: true };
});
handle('services:set', (_e, id, values) => {
  writeSettings(services.setService(readSettings(), id, values || {}, safeStorage));
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send('services:changed');
  return services.serviceStatus(readSettings(), safeStorage)[id];
});
handle('accounts:set', (_e, account) => {
  const r = services.setAccount(readSettings(), account || {}, safeStorage);
  writeSettings(r.settings);
  return r.id;
});
handle('accounts:delete', (_e, id) => {
  writeSettings(services.deleteAccount(readSettings(), id));
  return true;
});
// The password goes to the clipboard and is cleared after 30 s if still there; never to the window.
handle('accounts:copyPassword', (_e, id) => {
  const pw = services.accountPassword(readSettings(), id, safeStorage);
  if (!pw) throw new Error('Contul nu are parolă salvată.');
  clipboard.writeText(pw);
  setTimeout(() => {
    if (clipboard.readText() === pw) clipboard.writeText('');
  }, 30000);
  return true;
});
// Google OAuth (desktop loopback): access token ținut în memorie, refresh_token criptat în setări.
let gOAuth = { access: '', exp: 0 };
async function googleAccessToken(st) {
  const svc = services.getService(st, 'googleTranslate', safeStorage);
  if (!svc.refreshToken) return null;
  if (gOAuth.access && Date.now() < gOAuth.exp - 30000) return gOAuth.access;
  const t = await googleAuth.refreshAccessToken({ clientId: String(st.googleOAuthClientId || ''), refreshToken: svc.refreshToken });
  gOAuth = { access: t.access_token, exp: Date.now() + (Number(t.expires_in) || 3500) * 1000 };
  return gOAuth.access;
}

handle('translate:run', async (_e, { service = 'deepl', text, from, to } = {}) => {
  const st = readSettings();
  const opts = { text, from: from || st.translateFrom || 'auto', to: to || st.translateTo || 'ro' };
  if (service === 'google') {
    const at = await googleAccessToken(st).catch(() => null);
    if (at) return translate.googleTranslateOAuth({ ...opts, accessToken: at });
    return translate.googleTranslate({ ...opts, apiKey: services.getService(st, 'googleTranslate', safeStorage).apiKey });
  }
  return translate.deeplTranslate({ ...opts, apiKey: services.getService(st, 'deepl', safeStorage).apiKey });
});
// NotebookLM: fereastră de logare dedicată (partiție persistentă) — userul se loghează o dată
// pe Google, cookie-urile rămân în partiție și merg la serverul notebooklm-mcp ca mediu.
let nlmWin = null;
handle('nlm:login', async () => {
  if (nlmWin && !nlmWin.isDestroyed()) { nlmWin.focus(); return { opened: true }; }
  nlmWin = new BrowserWindow({ width: 1120, height: 820, title: 'NotebookLM — logare Google', autoHideMenuBar: true, webPreferences: { partition: 'persist:notebooklm' } });
  nlmWin.loadURL('https://notebooklm.google.com/');
  nlmWin.on('closed', () => { nlmWin = null; });
  return { opened: true };
});
handle('nlm:authStatus', async () => {
  const ses = require('electron').session.fromPartition('persist:notebooklm');
  const cookies = await ses.cookies.get({ domain: 'google.com' });
  const loggedIn = cookies.some((c) => /^(SID|__Secure-1PSID|__Secure-3PSID)$/.test(c.name));
  return { loggedIn, cookies: cookies.length };
});
handle('nlm:cookieHeader', async () => {
  const ses = require('electron').session.fromPartition('persist:notebooklm');
  const cookies = await ses.cookies.get({ domain: 'google.com' });
  return cookies.map((c) => `${c.name}=${c.value}`).join('; ');
});

handle('googleAuth:connect', async (e) => {
  const st = readSettings();
  const t = await googleAuth.desktopFlow({ clientId: String(st.googleOAuthClientId || ''), openExternal: (u) => shell.openExternal(u) });
  writeSettings(services.setService(readSettings(), 'googleTranslate', { refreshToken: t.refresh_token }, safeStorage));
  gOAuth = { access: t.access_token, exp: Date.now() + (Number(t.expires_in) || 3500) * 1000 };
  return { connected: true };
});
handle('googleAuth:disconnect', async () => {
  writeSettings(services.setService(readSettings(), 'googleTranslate', { refreshToken: '' }, safeStorage));
  gOAuth = { access: '', exp: 0 };
  return { connected: false };
});
handle('googleAuth:status', async () => {
  const st = readSettings();
  const svc = services.getService(st, 'googleTranslate', safeStorage);
  return { connected: Boolean(svc.refreshToken), hasClientId: Boolean(st.googleOAuthClientId) };
});

// Synonyms read in-app from sinonimul.ro (no key needed); only the one HTTP request leaves the app.
// Live dictation-engine stats (ADL §12): CPU%/RAM of DTED.exe & whisper-server.exe + GPU/VRAM
// from nvidia-smi (present only on NVIDIA machines). CPU% is differential between polls.
const dictationStats = require('../lib/dictationStats.cjs');
const ENGINE_IMAGES = ['DTED.exe', 'whisper-server.exe'];
let lastSample = null; // pid -> { cpuSec, at }
handle('dictation:stats', async () => {
  const exec = (cmd, opts = {}) => new Promise((resolve) => {
    try {
      require('child_process').exec(cmd, { timeout: 4000, windowsHide: true, ...opts }, (err, stdout) => resolve(err ? '' : String(stdout || '')));
    } catch { resolve(''); }
  });
  const csv = await exec(`tasklist /FI "IMAGENAME eq DTED.exe" /FO CSV /NH & tasklist /FI "IMAGENAME eq whisper-server.exe" /FO CSV /NH`);
  const enginesRaw = dictationStats.aggregateTasklist(csv, ENGINE_IMAGES);
  // CPU%: sample TotalProcessorTime per PID twice across polls (state kept in main).
  const ps = await exec(`powershell -NoProfile -Command "Get-Process DTED,whisper-server -ErrorAction SilentlyContinue | Select-Object Id,@{n='cpu';e={$_.TotalProcessorTime.TotalSeconds}} | ConvertTo-Json -Compress"`);
  let cpuNow = {};
  try {
    const arr = JSON.parse(ps || '[]');
    for (const p of (Array.isArray(arr) ? arr : [arr])) if (p && p.Id) cpuNow[p.Id] = Number(p.cpu) || 0;
  } catch { /* PowerShell absent/fail: CPU% rămâne n/d */ }
  const now = Date.now();
  const engines = enginesRaw.map((en) => {
    let cpuPct = null;
    const deltas = en.pids.map((pid) => {
      const prev = lastSample && lastSample.pids ? lastSample.pids[pid] : null;
      const cur = cpuNow[pid];
      if (prev && isFinite(cur) && cur >= prev.cpuSec) {
        const wall = (now - prev.at) / 1000;
        return dictationStats.computeCpuPct(prev.cpuSec, cur, wall);
      }
      return null;
    }).filter((x) => x !== null);
    if (deltas.length) cpuPct = Math.round(deltas.reduce((a, b) => a + b, 0) / deltas.length);
    return { ...en, cpuPct };
  });
  lastSample = { at: now, pids: cpuNow };
  // GPU/VRAM via nvidia-smi (doar NVIDIA); eșuează silențios altfel.
  let gpu = { present: false };
  try {
    const g = await exec('nvidia-smi --query-gpu=memory.used,memory.total,utilization.gpu --format=csv,noheader,nounits');
    const parsed = dictationStats.parseNvidiaSmi(g);
    if (parsed) gpu = { present: true, ...parsed };
  } catch { /* fără NVIDIA */ }
  return { engines, gpu };
});

handle('synonyms:fetch', (_e, word) => synonyms.fetchSynonyms({ word, signal: AbortSignal.timeout(10000) }));
handle('zotero:import', async (_e, { collection } = {}) => {
  const zt = services.getService(readSettings(), 'zotero', safeStorage);
  return { entries: await require('../lib/zotero.cjs').fetchZoteroLibrary({ userId: zt.userId, apiKey: zt.apiKey, collection }) };
});
// Ajutor → Conectează la Claude (MCP): the installed app runs the MCP server itself (no Node.js needed).
const mcpEntry = ({ projects = [], readOnly = true } = {}) =>
  require('../lib/mcpConfig.cjs').serverEntry({ execPath: process.execPath, serverPath: path.join(app.getAppPath(), 'mcp', 'server.mjs'), projects, readOnly });
function liveFor(e, dir) {
  const wc = e.sender, id = wc.id;
  const valid = () => !wc.isDestroyed() && claims.dirOf(id) === dir && claims.ownerOf(dir) === id && isAppUrl(wc.getURL());
  if (!valid() || e.senderFrame !== wc.mainFrame) throw Error('Active project required');
  if (!liveSessions.has(id)) {
    const session = require('./liveSession.cjs').createSession({
      dir, wc, profile: app.getPath('userData'), appRoot: app.getAppPath(), valid,
      onWrite(doc, html) {
        noteSelfWrite(path.join(dir, 'docs', doc + '.html'), html);
        dirtyDirs.add(dir);
      }
    });
    liveSessions.set(id,session);
    session.catch(() => { if(liveSessions.get(id)===session)liveSessions.delete(id); });
  }
  return liveSessions.get(id);
}
handle('live:control', async (e,dir,opts) => ({
  ...await (await liveFor(e,dir)).control(opts),
  reads:editorReads.stats()
}));
handle('live:reply', async (e,dir,response) => (await liveFor(e,dir)).reply(response));
handle('live:commit', async (e,dir,proposal) => (await liveFor(e,dir)).commit({proposal}));
function fileEntry(e,opts) {
  const dir=claims.dirOf(e.sender.id);
  if(!dir||opts?.projects?.length!==1||opts.projects[0]!==dir)throw Error('Select the open project');
  return mcpEntry({projects:[dir],readOnly:true});
}
handle('mcp:connectInfo', async (_e, opts = {}) => {
  const mc = require('../lib/mcpConfig.cjs');
  const entry = fileEntry(_e,opts);
  const clients = mc.MCP_CLIENTS.map((c) => ({
    id: c.id,
    label: c.label,
    kind: c.kind,
    detected: mc.clientDetected(c.id),
    path: mc.clientConfigPath(c.id),
    command: c.id === 'claudeCode' ? mc.claudeCodeCommand(entry) : null,
    preview: c.kind === 'command' ? null : mc.previewClientConfig(c.id, entry),
  }));
  return { entry, command: mc.claudeCodeCommand(entry), desktopConfig: mc.claudeDesktopConfigPath(), clients };
});
handle('mcp:connectDesktop', async (_e, opts = {}) => require('../lib/mcpConfig.cjs').writeClaudeDesktopConfig(fileEntry(_e,opts)));
handle('mcp:connectClient', async (_e, { id, opts = {} } = {}) => require('../lib/mcpConfig.cjs').writeClientConfig(id, fileEntry(_e,opts)));
handle('tts:speak', async (_e, { text } = {}) => {
  const sp = services.getService(readSettings(), 'speechify', safeStorage);
  return translate.speechifySpeak({ apiKey: sp.apiKey, voiceId: sp.voiceId, text });
});
handle('grammar:check', async (_e, { text, language } = {}) => {
  const lt = services.getService(readSettings(), 'languagetool', safeStorage);
  return translate.languageToolCheck({ text, language: language || 'auto', username: lt.username, apiKey: lt.apiKey });
});
handle('nlm:open', async () => {
  const url = notebookLm.notebookUrl(readSettings().notebookLmUrl);
  await shell.openExternal(url);
  return url;
});

let quitting = false;
app.on('before-quit', (event) => {
  if (quitting || dirtyDirs.size === 0) return;
  // Per project: program backupOnClose, or the project's own onClose when it overrides; excluded never.
  const onClose = (_dir, ps) => !ps.backupExcluded && ps.backupOnClose !== false;
  const s = backupSettings();
  if (![...dirtyDirs].some((dir) => onClose(dir, projectBackupSettings(dir, s)))) return;
  event.preventDefault();
  quitting = true;
  backupAll(onClose).finally(() => app.quit());
});
app.on('will-quit', () => {
  for(const s of liveSessions.values())s.then(v=>v.stop()).catch(()=>{});
  processClaims.releaseAll();
  stopBackupWorker();
});

// Single instance: a second launch focuses the existing app instead of starting
// another process (several windows live inside the one instance).
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  try {
    dialog.showMessageBoxSync({
      type: 'info',
      title: 'Pneuma Sofer este deja deschis',
      message: `Această lansare Pneuma Sofer v${app.getVersion()} nu a fost deschisă.`,
      detail: 'Rulează deja o altă instanță. Folosește fereastra existentă pentru a evita versiuni sau proiecte concurente.',
    });
  } catch { /* the first instance may have closed while this notice was shown */ }
  app.quit();
} else {
  app.on('second-instance', () => {
    const win = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows().find((w) => w.isVisible());
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    } else createWindow();
  });
}

app.whenReady().then(() => {
  if (!gotLock) return;
  try {
    const migrated = backup.migrateBackupKeep(readSettings(), fs.existsSync(settingsFile()));
    if (migrated) writeSettings(migrated);
  } catch (err) {
    console.error('Migrarea setărilor de backup a eșuat', err);
  }
  try {
    migrateAiKeys();
  } catch (err) {
    console.error('Migrarea cheii API a eșuat', err);
  }
  scheduleBackups();
  createWindow();
  setTimeout(() => whisper.autoInstall?.(), 5000); // dictation ready without a trip to Settings
  app.on('activate', () => {
    if (!BrowserWindow.getAllWindows().some((w) => w.isVisible())) createWindow();
  });
});
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
