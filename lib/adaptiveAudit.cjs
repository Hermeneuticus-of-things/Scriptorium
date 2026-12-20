'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { walk } = require('./treeCore.cjs');
const preferences = require('./auditPreferences.cjs');
const { htmlToText } = require('./textCore.cjs');

async function manuscript(dir, signal) {
  const root = await fs.realpath(dir);
  async function read(relative) {
    const file = path.join(root, relative);
    if (await fs.realpath(file) !== file || (await fs.stat(file)).nlink !== 1)
      throw Error('Audit refused linked project data');
    return fs.readFile(file, {encoding:'utf8', signal});
  }
  const project = JSON.parse(await read('project.json'));
  const draft = project.tree.find(n => n.root === 'draft');
  if (!draft) throw Error('Missing draft');
  const nodes = [], docs = [];
  for (const chapter of draft.children || []) {
    walk([chapter], n => nodes.push({ ...n, chapter:chapter.id, chapterTitle:String(chapter.title || '') }));
  }
  let missing = 0, empty = 0;
  for (const { id, title, chapter, chapterTitle } of nodes) {
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(id)) throw Error('Invalid document id');
    try {
      const text = htmlToText(await read(path.join('docs', id + '.html'))).trim();
      if (text) docs.push({ id, chapter, chapterTitle, title: String(title || ''), text });
      else empty++;
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
      missing++;
    }
  }
  return { docs, inventory: { draftNodes: nodes.length, missing, empty } };
}
async function audit(dir, op, options = {}, signal) {
  if (!['profiles','resolve','run','preview'].includes(op)) throw Error('Invalid audit operation');
  preferences.validate(options);
  const saved = op === 'profiles' ? {} : await preferences.read(dir);
  if (op === 'preview') op = 'run';
  else options = { ...saved, ...options };
  const { docs, inventory } = op === 'profiles' ? {} : await manuscript(dir, signal);
  const bin = path.join(__dirname, process.platform === 'win32' ? 'pneuma-audit.exe' : 'pneuma-audit');
  return new Promise((resolve, reject) => {
    const child = execFile(bin, [], { windowsHide: true, signal, timeout: 60000, maxBuffer: 64*1024*1024 }, (err, stdout) => {
      if (err) return reject(Error(err.code === 'ENOENT' ? 'Rulează npm run audit:build' : 'Auditul a eșuat sau a depășit limita locală.'));
      try { resolve({ ...JSON.parse(stdout), inventory, saved }); } catch (e) { reject(e); }
    });
    child.stdin.on('error', reject);
    child.stdin.end(JSON.stringify({ op, docs, options }));
  });
}
module.exports = { audit };
