import {it,expect} from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import root from '../electron/profileRoot.cjs';

it('keeps native lock location even with a different environment',()=>{
  expect(root({getPath:()=> 'native'},{})).toBe('native');
});
it('recovers the standard roaming folder only, never creates a second lock root elsewhere',()=>{
  const USERPROFILE=fs.mkdtempSync(path.join(os.tmpdir(),'profile-root-'));
  const APPDATA=path.join(USERPROFILE,'AppData','Roaming');
  let value;
  const app={getPath(){if(!value)throw Error('missing');return value;},setPath(k,v){expect(k).toBe('appData');value=v;}};
  try {
    expect(()=>root(app,{USERPROFILE,APPDATA:USERPROFILE})).toThrow('missing');
    expect(root(app,{USERPROFILE,APPDATA})).toBe(APPDATA);
    expect(fs.statSync(APPDATA).isDirectory()).toBe(true);
  } finally {fs.rmSync(USERPROFILE,{recursive:true,force:true});}
});
