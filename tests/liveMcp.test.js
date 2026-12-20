import {describe,it,expect} from 'vitest';
import {createRequire} from 'node:module';
import {randomBytes} from 'node:crypto';
const require=createRequire(import.meta.url);
const {editorReads}=require('../lib/editorReads.cjs');
const {mergeCodexConfig}=require('../lib/mcpConfig.cjs');
const wire=require('../lib/liveWire.cjs');

describe('MCP Live',()=>{
  it('replaces its own TOML table without leaving a stale args array',()=>{
    const entry={command:'test',args:['live.mjs'],env:{PNEUMA_LIVE_KEY:'synthetic'}};
    const old='[mcp_servers.pneuma]\ncommand="old"\nargs=["first","second"]\n[other]\nvalue=1\n';
    const result=mergeCodexConfig(old,entry);
    expect(result).not.toContain('second');
    expect(result).toContain('[other]\nvalue=1');
    expect(mergeCodexConfig(result,entry)).toBe(result);
  });
  it('aborts an in-flight call and recovers after listener restart',async()=>{
    const key=randomBytes(32).toString('hex');
    const cancel=new AbortController();
    let closed;
    const disconnected=new Promise(resolve=>{closed=resolve;});
    const stop=await wire.listen(key,async(_,signal)=>{
      signal.addEventListener('abort',closed);
      cancel.abort();
      await disconnected;
    });
    try{await expect(wire.request(key,{},cancel.signal)).rejects.toThrow();await disconnected;}finally{stop();}
    const end=await wire.listen(key,async()=>({ok:true}));
    try{expect(await wire.request(key,{})).toEqual({ok:true});}finally{end();}
  });
  it('bounds reads and lets the message loop and foreground document run ahead of background notes',async()=>{
    let count=0,max=0;
    const order=[];
    const queue=editorReads(async file=>{
      order.push(file);max=Math.max(max,++count);
      await new Promise(resolve=>setTimeout(resolve,2));count--;return 'text';
    });
    const batch=Array.from({length:319},(_,i)=>queue.load(1,'book','d'+i,'notes'));
    const active=queue.load(1,'book','active','docs');
    await active;
    expect(order[3]).toContain('active.html');
    expect(queue.stats().queued).toBeGreaterThan(200);
    await Promise.all(batch);expect(max).toBe(3);
    expect(()=>queue.load(1,'book','../invalid','docs')).toThrow();
  });
  it('does not return a stale read across a write and cancels pending work on close',async()=>{
    let reads=0;
    const q=editorReads(async file=>{if(++reads===1){q.changed(file);return 'old';}return 'new';});
    expect(await q.load(1,'a','d','docs')).toBe('new');
    const pending=Array.from({length:10},()=>q.load(1,'a','d','notes'));
    q.cancel(1);
    expect((await Promise.allSettled(pending)).every(x=>x.status==='rejected')).toBe(true);
  });
});
