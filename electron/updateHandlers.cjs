// Updates from GitHub Releases: IPC update:check / update:download / update:install and the background
// checks: once per day (10 s after start when the last check is older than 24 h, then every 24 h; on window focus
// only when the last check is older than 24 h). The manual check always asks GitHub (conditional request, ETag).
const os = require('os');
const path = require('path');
const fs = require('fs');
const { createHash } = require('crypto');
const { once } = require('events');
const { spawn } = require('child_process');
const updater = require('../lib/updater.cjs');

module.exports = function updateHandlers({ handle, app, net, shell, BrowserWindow, getSettings, setSettings, githubToken }) {
  const cache = {}; // ETag + last release body (conditional requests)
  let lastInfo = null;
  let downloaded = null;
  let operationActive = false;
  let installerStarted = false;
  const validDigest = (sha) => /^[0-9a-f]{64}$/i.test(sha || '');
  const busy = () => new Error('O actualizare este deja în curs.');
  const portable = updater.isPortable();
  const fetchImpl = (url, opts) => net.fetch(url, opts);
  // The stored GitHub token (Settings → Servicii și conturi), read fresh each call; env is the fallback.
  const token = typeof githubToken === 'function' ? githubToken : () => process.env.SCRIBNER_GITHUB_TOKEN || '';
  const broadcast = (channel, payload) => {
    for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(channel, payload);
  };

  async function check() {
    lastInfo = await updater.checkLatest({ fetchImpl, currentVersion: app.getVersion(), portable, token: token(), cache });
    return lastInfo;
  }
  // Background check: the windows show the banner (once per new version, remembered by the renderer).
  async function scheduledCheck() {
    const info = await check();
    if (info.newer) broadcast('update:available', info);
  }

  const enabled = () => getSettings().autoUpdateCheck !== false;
  // Only packaged builds check on their own (development and tests run without network chatter).
  const auto = app.isPackaged && process.env.SCRIBNER_NO_UPDATE_CHECK !== '1';
  const scheduler = updater.createScheduler({
    check: scheduledCheck,
    enabled: auto && enabled(),
    lastCheck: getSettings().updateLastCheck || 0,
    onChecked: (t) => setSettings({ updateLastCheck: t }),
  });
  app.on('browser-window-focus', () => scheduler.poke());
  app.on('before-quit', () => scheduler.stop());

  handle('update:check', () => check());
  handle('update:configure', () => {
    if (auto) scheduler.configure({ enabled: enabled() });
    return true;
  });
  handle('update:download', async (event) => {
    if (operationActive || installerStarted) throw busy();
    operationActive = true;
    downloaded = null;
    let dir;
    try {
      const info = lastInfo && lastInfo.newer ? lastInfo : await check();
      if (!info.newer) throw new Error('Programul este deja la zi.');
      if (!validDigest(info.sha256)) {
        throw new Error('Versiunea publicată nu furnizează o amprentă SHA-256 validă pentru acest fișier.');
      }
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pneuma-update-'));
      let lastSent = 0;
      const result = await updater.downloadAsset({
        fetchImpl,
        info,
        dir,
        token: token(),
        onProgress: ({ received, total }) => {
          const now = Date.now();
          if (now - lastSent < 150 && received !== total) return;
          lastSent = now;
          if (!event.sender.isDestroyed()) event.sender.send('update:progress', { received, total });
        },
      });
      if (!result.verified || result.sha256 !== info.sha256.toLowerCase()) {
        throw new Error('Amprenta SHA-256 a actualizării nu a putut fi verificată.');
      }
      downloaded = { ...result, expectedSha256: info.sha256.toLowerCase() };
      return { ...result, portable, version: info.latest };
    } catch (error) {
      // The downloader removes incomplete files. Reclaim an empty temporary directory.
      if (dir) { try { fs.rmdirSync(dir); } catch { /* best effort */ } }
      throw error;
    } finally {
      operationActive = false;
    }
  });
  handle('update:install', async () => {
    if (operationActive || installerStarted) throw busy();
    if (!downloaded) throw new Error('Descarcă mai întâi versiunea nouă.');
    operationActive = true;
    try {
      const candidate = downloaded;
      const hash = createHash('sha256');
      try {
        for await (const chunk of fs.createReadStream(candidate.file)) hash.update(chunk);
      } catch {
        downloaded = null;
        throw new Error('Fișierul actualizării nu mai poate fi citit. Descarcă-l din nou.');
      }
      if (!validDigest(candidate.expectedSha256) || hash.digest('hex') !== candidate.expectedSha256) {
        downloaded = null;
        throw new Error('Amprenta SHA-256 a actualizării nu se mai potrivește. Descarcă fișierul din nou.');
      }
      if (portable) {
        shell.showItemInFolder(candidate.file);
        return { portable: true, file: candidate.file };
      }
      if (process.platform !== 'win32') throw new Error('Instalarea automată este disponibilă doar pe Windows.');
      const child = spawn(candidate.file, updater.INSTALLER_ARGS, { detached: true, stdio: 'ignore' });
      await once(child, 'spawn');
      child.unref();
      installerStarted = true;
      downloaded = null;
      // The renderer saved before calling; before-quit makes the closing backup.
      setTimeout(() => app.quit(), 300);
      return { portable: false };
    } finally {
      operationActive = false;
    }
  });
  return { scheduler, check };
};
