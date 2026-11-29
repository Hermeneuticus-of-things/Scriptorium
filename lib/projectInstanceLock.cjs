'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function canonical(dir) {
  let resolved = path.resolve(String(dir || ''));
  try { resolved = fs.realpathSync.native(resolved); } catch { /* project may be created after claiming */ }
  return process.platform === 'win32' || process.platform === 'darwin' ? resolved.toLowerCase() : resolved;
}

function keyFor(dir) {
  return crypto.createHash('sha256').update(canonical(dir)).digest('hex');
}

function processAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error && error.code === 'EPERM';
  }
}

// Ora de pornire a procesului (ms), sau null dacă nu se poate afla.
function processStartMs(pid) {
  try {
    if (process.platform === 'win32') {
      const { execFileSync } = require('child_process');
      const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
        `(Get-Process -Id ${Number(pid)} -ErrorAction Stop).StartTime.ToUniversalTime().ToString('o')`],
      { encoding: 'utf8', timeout: 8000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      const ms = Date.parse(out);
      return Number.isFinite(ms) ? ms : null;
    }
    if (process.platform === 'linux') {
      const stat = fs.readFileSync(`/proc/${Number(pid)}/stat`, 'utf8');
      const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
      const ticks = Number(fields[19]);
      const uptime = Number(fs.readFileSync('/proc/uptime', 'utf8').split(' ')[0]);
      if (!Number.isFinite(ticks) || !Number.isFinite(uptime)) return null;
      return Date.now() - uptime * 1000 + (ticks / 100) * 1000;
    }
  } catch { /* procesul a dispărut sau informația nu e disponibilă */ }
  return null;
}

// Proprietarul e viu numai dacă PID-ul trăiește ȘI procesul a pornit înainte de scrierea lockului.
// Un PID refolosit de un proces pornit ulterior nu mai e proprietarul.
function ownerAlive(owner, { alive = processAlive, startMs = processStartMs, slackMs = 5000 } = {}) {
  const pid = Number(owner && owner.pid);
  if (!alive(pid)) return false;
  const lockedAt = Date.parse(owner && owner.startedAt);
  if (!Number.isFinite(lockedAt)) return true;
  const started = startMs(pid);
  if (started == null) return true;
  return started <= lockedAt + slackMs;
}

function createProjectInstanceLock({ root, pid = process.pid, version = '', execPath = process.execPath, alive = processAlive, startMs = processStartMs } = {}) {
  if (!root) throw new Error('Directorul lockului de proiect este obligatoriu.');
  const held = new Map();
  const fileFor = (dir) => path.join(root, `${keyFor(dir)}.json`);
  const ownerRecord = (dir) => ({
    pid,
    version: String(version || ''),
    execPath: String(execPath || ''),
    projectDir: path.resolve(dir),
    startedAt: new Date().toISOString(),
  });

  function readOwner(file) {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
  }

  function claim(dir) {
    const projectDir = path.resolve(dir);
    const file = fileFor(projectDir);
    fs.mkdirSync(root, { recursive: true });
    const record = ownerRecord(projectDir);
    try {
      fs.writeFileSync(file, JSON.stringify(record, null, 2), { encoding: 'utf8', flag: 'wx' });
      held.set(canonical(projectDir), { file, token: `${record.pid}:${record.startedAt}` });
      return { ok: true, owner: record };
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const owner = readOwner(file);
      if (owner && owner.pid === pid && owner.execPath === execPath) {
        held.set(canonical(projectDir), { file, token: `${owner.pid}:${owner.startedAt}` });
        return { ok: true, owner };
      }
      if (owner && ownerAlive(owner, { alive, startMs })) return { ok: false, owner };
      try { fs.rmSync(file, { force: true }); } catch { return { ok: false, owner, stale: true }; }
      try {
        fs.writeFileSync(file, JSON.stringify(record, null, 2), { encoding: 'utf8', flag: 'wx' });
        held.set(canonical(projectDir), { file, token: `${record.pid}:${record.startedAt}` });
        return { ok: true, owner: record, recovered: true };
      } catch (retryError) {
        if (retryError.code === 'EEXIST') return { ok: false, owner: readOwner(file) };
        throw retryError;
      }
    }
  }

  function release(dir) {
    const k = canonical(dir);
    const state = held.get(k);
    if (!state) return false;
    held.delete(k);
    const owner = readOwner(state.file);
    if (owner && `${owner.pid}:${owner.startedAt}` === state.token) {
      try { fs.rmSync(state.file, { force: true }); } catch { /* best effort on shutdown */ }
    }
    return true;
  }

  function releaseAll() {
    for (const dir of [...held.keys()]) release(dir);
  }

  function ownerOf(dir) {
    return readOwner(fileFor(dir));
  }

  return { claim, release, releaseAll, ownerOf, fileFor, canonical };
}

module.exports = { canonical, keyFor, processAlive, processStartMs, ownerAlive, createProjectInstanceLock };
