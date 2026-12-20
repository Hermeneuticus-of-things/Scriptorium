import {it,expect} from 'vitest';
import store from '../lib/store.cjs';
import path from 'node:path';

it('keeps badge dates, skips backup and limits simultaneous directory reads',async()=>{
  let pending=0, peak=0;
  const list=async dir=>{
    if(path.basename(dir)==='snapshots')return ['a','b','c','_backup'];
    peak=Math.max(peak,++pending);
    await new Promise(resolve=>setTimeout(resolve,5));
    pending--;
    return ['x.txt','2026-02-11T10-30-10-000Z.json'];
  };
  const out=await store.snapshotCountsAsync('demo',()=>true,list);
  expect(Object.keys(out).sort()).toEqual(['a','b','c']);
  expect(out.a).toEqual({count:1,last:'2026-02-11T10:30:10.000Z'});
  expect(peak).toBe(2);
});
it('abandons pending work when the user changes projects',async()=>{
  let active=true, reads=0;
  const out=await store.snapshotCountsAsync('demo',()=>active,async dir=>{
    if(path.basename(dir)==='snapshots')return ['a','b','c'];
    reads++;active=false;
    return ['1.json'];
  });
  expect(out).toEqual({});
  expect(reads).toBe(1);
});
