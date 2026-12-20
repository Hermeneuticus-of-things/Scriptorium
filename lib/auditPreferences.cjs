'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { createHash, randomUUID } = require('node:crypto');

function validate(opts) {
  if (!opts || typeof opts !== 'object' || Array.isArray(opts) ||
      Object.keys(opts).some(k => !['genre','language','sentenceWords'].includes(k)) ||
      (opts.genre !== undefined && !['fiction','general','expository'].includes(opts.genre)) ||
      (opts.language !== undefined && !['ro','en','und'].includes(opts.language)) ||
      (opts.sentenceWords !== undefined && !(Number.isInteger(opts.sentenceWords) && opts.sentenceWords >= 5 && opts.sentenceWords <= 200)))
    throw Error('Invalid audit options');
  return opts;
}
async function filename(dir) {
  const root = await fs.realpath(dir);
  const key = createHash('sha256').update(JSON.stringify([root,(await fs.stat(root)).birthtimeMs])).digest('hex');
  const home = process.platform === 'win32' ? process.env.APPDATA : process.env.XDG_CONFIG_HOME;
  return path.join(home || path.join(os.homedir(),'.config'),'Pneuma Sofer','audit-preuma',key+'.json');
}
async function read(dir) {
  const file = await filename(dir);
  try { return validate(JSON.parse(await fs.readFile(file,'utf8'))); }
  catch (e) { if (e.code === 'ENOENT') return {}; throw e; }
}
// Called only by the explicit save/reset action in the owner window.
async function save(dir, options) {
  validate(options);
  const file = await filename(dir);
  if (!Object.keys(options).length) {
    await fs.rm(file,{force:true});
    return;
  }
  await fs.mkdir(path.dirname(file),{recursive:true});
  const tmp = file+'.'+randomUUID();
  await fs.writeFile(tmp,JSON.stringify(options),{flag:'wx',mode:0o600});
  try { await fs.rename(tmp,file); }
  catch (e) { await fs.rm(tmp,{force:true}); throw e; }
}
module.exports = {read,save,validate};
