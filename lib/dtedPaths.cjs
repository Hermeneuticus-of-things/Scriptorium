'use strict';

const fs = require('fs');
const path = require('path');

const DTED_ROOT_NAME = 'Dictare&Transcriere Română';
const LEGACY_INSTALL_DIR = 'D&TED – Dictare și transcriere în limba română';
const EXECUTABLE = 'DTED.exe';
const PACKAGE = 'dictare_transcriere_romana';

function dtedRoot(env = process.env) {
  if (!env.LOCALAPPDATA) throw new Error('LOCALAPPDATA nu este disponibil pentru D&TED.');
  return path.join(env.LOCALAPPDATA, DTED_ROOT_NAME);
}

function dtedProgramDir(env = process.env) {
  return path.join(dtedRoot(env), 'program');
}

function dtedProgramDirFromRoot(root) {
  return path.join(String(root), 'program');
}

function dtedManifestPathFromRoot(root) {
  return path.join(String(root), 'versiuni.json');
}

function dtedManifestPath(env = process.env) {
  return path.join(dtedRoot(env), 'versiuni.json');
}

function dtedBackupPath(env = process.env, timestamp = Date.now()) {
  return path.join(dtedRoot(env), `program.backup-${timestamp}`);
}

function legacyDtedDirs(env = process.env) {
  const roots = [env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Programs'), env.ProgramFiles, env['ProgramFiles(x86)']].filter(Boolean);
  const names = [LEGACY_INSTALL_DIR];
  for (const root of roots) {
    try {
      for (const name of fs.readdirSync(root)) if (/^D&TED/i.test(name) && !names.includes(name)) names.push(name);
    } catch {
      // Directory absent or inaccessible; another root may still be usable.
    }
  }
  return roots.flatMap((root) => names.map((name) => path.join(root, name)));
}

function findExecutable(root, depth = 3) {
  if (!root) return null;
  try {
    if (fs.statSync(root).isFile()) return path.basename(root).toLowerCase() === EXECUTABLE.toLowerCase() ? root : null;
  } catch {
    return null;
  }
  if (depth < 0) return null;
  let entries;
  try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch { return null; }
  for (const entry of entries) {
    const full = path.join(root, entry.name);
    if (entry.isFile() && entry.name.toLowerCase() === EXECUTABLE.toLowerCase()) return full;
  }
  if (depth === 0) return null;
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name === 'node_modules') continue;
    const hit = findExecutable(path.join(root, entry.name), depth - 1);
    if (hit) return hit;
  }
  return null;
}

function resolveDtedExecutable(programDir) {
  const exe = findExecutable(programDir, 3);
  return exe || null;
}

function resolveDtedPackage(programDir) {
  const candidates = [
    path.join(programDir, PACKAGE, '__main__.py'),
    path.join(programDir, PACKAGE, '__init__.py'),
  ];
  return candidates.find((file) => fs.existsSync(file)) || null;
}

module.exports = {
  DTED_ROOT_NAME,
  LEGACY_INSTALL_DIR,
  EXECUTABLE,
  PACKAGE,
  dtedRoot,
  dtedProgramDir,
  dtedProgramDirFromRoot,
  dtedManifestPath,
  dtedManifestPathFromRoot,
  dtedBackupPath,
  legacyDtedDirs,
  findExecutable,
  resolveDtedExecutable,
  resolveDtedPackage,
};
