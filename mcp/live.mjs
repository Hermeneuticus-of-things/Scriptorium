import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { randomUUID } from 'node:crypto';
import tools from '../lib/liveTools.cjs';
import wire from '../lib/liveWire.cjs';
import { z } from 'zod';
const key=process.env.PNEUMA_LIVE_KEY;
if(!/^[a-f0-9]{64}$/.test(key||'')) throw Error('Configure Pneuma Live in the editor');
const session=randomUUID();
const server=new McpServer({name:'pneuma-live',version:'1.0.0'});
const send=(name,args,signal)=>wire.request(key,{name,args,session},signal);
for(const [name,[description,shape]] of Object.entries(tools)){
  server.registerTool(name,{description,inputSchema:z.object(shape).strict()},async(args,extra)=>{
    try{
      const data=await send(name,args,extra.signal);
      return {structuredContent:data,content:[{type:'text',text:JSON.stringify(data)}]};
    } catch(e){return {isError:true,content:[{type:'text',text:e.message}]};}
  });
}
await server.connect(new StdioServerTransport());
const pulse=()=>send('ping',{}).catch(()=>{});
pulse();
setInterval(pulse,2000).unref();

// Passive editor-version heartbeat: never runs an audit, reads prose, flushes or focuses.
// This is attached to the authorized live transport and dies with it.
let revisionBusy=false;
const revisionPulse=async()=>{
  if(revisionBusy)return;revisionBusy=true;
  const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),5000);
  try{await send('get_rendered_revision',{},controller.signal);}catch{}
  finally{clearTimeout(timeout);revisionBusy=false;}
};
revisionPulse();
setInterval(revisionPulse,60000).unref();
