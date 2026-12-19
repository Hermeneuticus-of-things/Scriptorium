const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');
const { Writable, Readable } = require('node:stream');

const file = 'PneumaSofer-Setup-1.4.5.exe';
const bytes = Buffer.from('Candidate fixture; this is not an executable.');
const SHA = crypto.createHash('sha256').update(bytes).digest('hex');
const assetUrl = 'https://github.com/x/setup';

function fixture({ digest = SHA, rejectSpawn = false, beforeAsset } = {}) {
  const handles = new Map(), files = new Map(), spawns = [], quitTimers = [];
  let counter = 0, assetHits = 0;
  const virtualFs = {
    mkdtempSync: (prefix) => prefix + ++counter,
    mkdirSync() {},
    rmdirSync() {},
    rmSync: (k) => files.delete(k),
    renameSync(k, target) { files.set(target, files.get(k)); files.delete(k); },
    createWriteStream(k) {
      files.set(k, Buffer.alloc(0));
      return new Writable({ write(chunk, enc, done) {
        files.set(k, Buffer.concat([files.get(k), chunk])); done();
      } });
    },
    createReadStream(k) { return Readable.from([files.get(k)]); },
  };
  const globals = { Buffer, URL, process: { env: {}, platform: 'win32' },
    setTimeout: (f, n) => quitTimers.push(n), clearTimeout() {} };
  const load = (relative, imports) => {
    const module = { exports: {} };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', relative), 'utf8'), {
      ...globals, module, require: (name) => imports[name] || require(name),
    }, { filename: relative });
    return module.exports;
  };
  const updater = load('lib/updater.cjs', { fs: virtualFs });
  const register = load('electron/updateHandlers.cjs', {
    fs: virtualFs, '../lib/updater.cjs': updater,
    child_process: { spawn(filename, args) {
      spawns.push({ filename, args });
      const child = new EventEmitter();
      child.unref = () => {};
      queueMicrotask(() => rejectSpawn ? child.emit('error', Error('fixture spawn rejected')) : child.emit('spawn'));
      return child;
    } }
  });
  const net = { async fetch(url) {
    if (url === assetUrl) { assetHits++; if (beforeAsset) await beforeAsset; return new Response(bytes); }
    return new Response(JSON.stringify({ tag_name: 'v1.4.5', assets: [
      { name: 'PneumaSofer-1.4.5-portabil.exe', browser_download_url: 'https://github.com/x/portable' },
      { name: file, size: bytes.length, browser_download_url: assetUrl,
        digest: digest ? 'sha256:' + digest : '' }
    ] }));
  } };
  register({ handle: (name, fn) => handles.set(name, fn), net,
    app: { isPackaged: false, getVersion: () => '1.4.4', on() {} },
    getSettings: () => ({}), githubToken: () => '',
    BrowserWindow: { getAllWindows: () => [] },
  });
  return { files, spawns, quitTimers, get assetHits() { return assetHits; },
    call: (name) => handles.get('update:' + name)({ sender: { isDestroyed: () => false, send() {} } }) };
}

test('detects newer release, chooses Windows setup, verifies SHA and spawns once', async () => {
  const f = fixture();
  const info = await f.call('check');
  assert.equal(info.newer, true);
  assert.equal(info.asset.name, file);
  const x = await f.call('download');
  assert.equal(x.verified, true);
  await f.call('install');
  assert.equal(f.spawns.length, 1);
  assert.ok(f.spawns[0].args.includes('/RESTARTAPPLICATIONS'));
  assert.equal(f.quitTimers.length, 1);
  await assert.rejects(f.call('install'), /deja/);
});

test('missing digest is rejected before fetching executable', async () => {
  const f = fixture({ digest: '' });
  await assert.rejects(f.call('download'), /SHA-256/);
  assert.equal(f.assetHits, 0);
  await assert.rejects(f.call('install'), /Descarcă/);
  assert.equal(f.spawns.length, 0);
});

test('wrong digest discards partial and blocks installer', async () => {
  const f = fixture({ digest: '0'.repeat(64) });
  await assert.rejects(f.call('download'), /SHA-256/);
  assert.equal(f.files.size, 0);
  await assert.rejects(f.call('install'), /Descarcă/);
  assert.equal(f.spawns.length, 0);
});

test('same-size artifact modification after verified download blocks spawn', async () => {
  const f = fixture();
  const x = await f.call('download');
  f.files.set(x.file, Buffer.alloc(bytes.length));
  await assert.rejects(f.call('install'), /SHA-256/);
  await assert.rejects(f.call('install'), /Descarcă/);
  assert.equal(f.spawns.length, 0);
});

test('racing duplicate does not clear active download, and install waits until ready', async () => {
  let release;
  const f = fixture({ beforeAsset: new Promise(r => { release = r; }) });
  const active = f.call('download');
  await assert.rejects(f.call('download'), /deja/);
  await assert.rejects(f.call('install'), /deja/);
  release();
  assert.equal((await active).verified, true);
  await f.call('install');
  assert.equal(f.assetHits, 1);
  assert.equal(f.spawns.length, 1);
});

test('spawn failure leaves app open', async () => {
  const f = fixture({ rejectSpawn: true });
  await f.call('download');
  await assert.rejects(f.call('install'), /fixture spawn rejected/);
  assert.equal(f.quitTimers.length, 0);
});
