const crypto=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const {z}=require('zod');
const wire=require('../lib/liveWire.cjs');
const tools=require('../lib/liveTools.cjs');
const store=require('../lib/store.cjs');
const config=require('../lib/mcpConfig.cjs');
const {randomUUID}=crypto;
function deny(message){ throw Object.assign(Error(message),{publicMessage:message}); }
const active=p=>['preview','pending','applying'].includes(p.state);
const summary=p=>({proposal:p.proposal,id:p.input.id,status:p.state,expires:p.expires,agent:p.agent,session:p.session.slice(0,8),...p.result});
async function createSession({dir,wc,profile,appRoot,valid,onWrite}) {
  const root=fs.realpathSync.native(dir);
  const stat=fs.statSync(root);
  const book=crypto.createHash('sha256').update(JSON.stringify([root,stat.birthtimeMs])).digest('hex');
  const styleFile=path.join(profile,'live-'+book+'.json');
  const conventions=()=>fs.existsSync(styleFile)?JSON.parse(fs.readFileSync(styleFile,'utf8')):{rules:'',terms:''};
  const agents=new Map(),plans=new Map(),pending=new Map(),events=[];
  const exact={}, presence=new Map();
  let stopped=false,paused=false;
  const ackCache=require('../lib/renderAck.cjs').createAckCache();
  const {readPeers,seenTimes}=await import('../src/lib/team.js');
  const {registerExactPassageTools}=await import('../mcp/exactPassage.mjs');
  registerExactPassageTools({z,store,tool:(name,description,shape,fn)=>exact[name]=input=>fn(dir,z.object(shape).parse({...input,project:dir})),
    scoped:d=>d===dir,anonymized:()=>false,assertUnlocked:(d,id)=>{
      if(!fs.existsSync(path.join(d,'team')))return;
      const files=require('../lib/teamStore.cjs').teamFiles(d),now=Date.now();
      for(const [k,v] of Object.entries(files)) if(/^presence-.+\.json$/.test(k)){
        try{const row=JSON.parse(v);if(row.machine&&!presence.has(row.machine))presence.set(row.machine,{stamp:row.time,at:now});}catch{}
      }
      if(readPeers(seenTimes(files,presence,now),{now}).locks[id])deny('Team lock');
    }});
  function check(){
    if(stopped||!valid()||fs.realpathSync.native(dir)!==root||fs.statSync(root).birthtimeMs!==stat.birthtimeMs)deny('Project unavailable');
  }
  function record(agent,action,status,ms=0,operation){
    const row={time:new Date().toISOString(),agent,action,status,ms,operation};
    events.unshift(row); events.length=Math.min(50,events.length);
    if(action==='apply_exact_passage'||status==='failed'){
      try{
        const log=path.join(profile,'live-events.jsonl');
        if(fs.existsSync(log)&&fs.statSync(log).size>500000)fs.renameSync(log,log+'.old');
        fs.appendFileSync(log,JSON.stringify(row)+'\n',{mode:0o600});
      }catch{ /* activity is still visible in session */ }
    }
  }
  function sweep(){
    for(const [key,p] of plans){
      if(p.expires<Date.now()&&['preview','pending'].includes(p.state))p.state='expired';
      if(!active(p)&&p.expires+600000<Date.now())plans.delete(key);
    }
    for(const a of agents.values())for(const [id,t] of a.clients)if(Date.now()-t>5000)a.clients.delete(id);
  }
  function state(){
    sweep();
    return {paused,agents:[...agents.values()].map(a=>({agent:a.id,mode:a.mode,share:a.share,clients:[...a.clients.keys()].map(x=>x.slice(0,8))})),
      proposals:[...plans.values()].filter(p=>p.state==='pending').map(p=>({...summary(p),before:p.input.old_fragment,after:p.input.new_fragment})),
      events:events.slice(0,12)};
  }
  function notify(){if(!stopped&&!wc.isDestroyed())wc.send('live:state',state());}
  function ask(name,args,signal){
    check();
    if(signal?.aborted||pending.size>=32)deny('Busy or cancelled');
    return new Promise((resolve,reject)=>{
      const ticket=randomUUID();
      const finish=(error,value)=>{
        clearTimeout(timer);pending.delete(ticket);signal?.removeEventListener('abort',cancel);
        if(error)reject(Object.assign(Error(error),{publicMessage:error}));else resolve(value);
      };
      const cancel=()=>finish('Request interrupted. Check proposal_status before retry.');
      const timer=setTimeout(cancel,4500);
      signal?.addEventListener('abort',cancel,{once:true});
      pending.set(ticket,finish);
      wc.send('live:request',{ticket,name,args,dir});
    });
  }
  function authorize(a){
    check();
    if(agents.get(a.id)!==a)deny('Agent disconnected');
  }
  function canWrite(a){
    authorize(a);
    if(paused||!['propose','edit'].includes(a.mode))deny('Writes suspended or read only');
  }
  async function apply(p,signal){
    canWrite(p.owner); sweep();
    if(!['pending','preview'].includes(p.state))deny('Proposal expired or no longer pending');
    p.state='applying';
    try{
      const answer=await ask('commit',{proposal:p.proposal,id:p.input.id,expected:p.input.expected_sha256},signal);
      if(!p.result)deny('No commit confirmed');
      p.state=answer.visible?'visible':'saved';
      return summary(p);
    }finally{
      if(p.state==='applying')p.state=p.result?'saved':'refused';
      record(p.agent,'apply_exact_passage',p.state,0,p.result?.operation);notify();
    }
  }
  function commit({proposal}){
    const p=plans.get(proposal);
    if(!p||p.state!=='applying'||p.result||p.expires<Date.now())deny('No authorized commit');
    canWrite(p.owner);
    const r=exact.apply_exact_passage(p.input);
    p.result={snapshot:r.snapshot.file,operation:r.operation,after_sha256:r.after_sha256};
    const html=store.readDoc(dir,p.input.id);
    // Revalidate other pending edits only after our own verified, non-overlapping change.
    for(const q of plans.values()){
      if(q===p||q.state!=='pending'||q.input.id!==p.input.id||q.input.expected_sha256!==r.before_sha256)continue;
      try{
        const next={...q.input,expected_sha256:r.after_sha256};
        const preview=exact.preview_exact_passage(next);
        q.input={...next,proposed_sha256:preview.proposed_sha256};
        q.start=html.indexOf(next.old_fragment);q.end=q.start+next.old_fragment.length;
      }catch{q.state='stale';}
    }
    onWrite(p.input.id,html);
    return {html,...p.result};
  }
  async function dispatch(a,{name,args,session},signal){
    authorize(a);sweep();
    if(!z.string().uuid().safeParse(session).success)deny('Invalid session');
    a.clients.set(session,Date.now());
    if(name==='ping')return {online:true};
    if(!Object.hasOwn(tools,name))deny('Unknown operation');
    const input=z.object(tools[name][1]).strict().parse(args);
    const start=Date.now();
    let status='failed';
    try{
      const run=async()=>{
        if(name==='editorial_list' || name==='editorial_feedback'){
          if(name==='editorial_feedback'){
            canWrite(a);
            if(a.mode!=='edit')deny('Explicit edit permission required');
          }
          try {
            const value=require('../lib/editorialExchange.cjs').exchange(dir,input.change,'Live:'+a.id);
            return name==='editorial_list' ? {items:value} : value;
          } catch (error) {
            // Return only stable conflict codes. Never expose filesystem details.
            if (['VERSION_CONFLICT','OP_REUSED','STALE_OR_AMBIGUOUS','ANCHOR_CONFLICT','SCOPE_CONFLICT'].includes(error.message))
              deny(error.message);
            throw error;
          }
        }
        if(name==='get_editorial_context')return conventions();
        if(name==='check_terminology'){
          const {terms}=conventions();
          const variants=terms.split('\n').flatMap(line=>{
            const [preferred,...others]=line.split('|').map(s=>s.trim());
            return preferred?others.filter(Boolean).map(variant=>({preferred,variant})):[];
          });
          if(!variants.length)return {checked:0,findings:[]};
          const {documents}=await ask('list_binder',{},signal);
          const findings=[];
          let checked=0;
          for(const {id} of documents){
            authorize(a);
            signal.throwIfAborted();
            store.checkId(id);
            const file=path.join(root,'docs',id+'.html');
            try{
              if(await fs.promises.realpath(file)!==file||(await fs.promises.stat(file)).nlink!==1)deny('Linked file');
              const text=store.htmlToText(await fs.promises.readFile(file,{encoding:'utf8',signal}));
              for(const row of variants){
                const index=text.indexOf(row.variant);
                if(index>=0)findings.push({id,...row,index,status:'review'});
              }
              checked++;
            }catch(e){if(e.code!=='ENOENT')throw e;}
            if(findings.length>=500)break;
          }
          return {checked,total:documents.length,findings,partial:checked!==documents.length};
        }
        if(name==='get_active_project')return {book,title:store.loadProject(root,{readOnly:true}).title};
        if(name.startsWith('audit_')){
          if(a.busy)deny('Audit already running');
          a.busy=true;
          try{return await a.audit(dir,name,input,signal);}finally{a.busy=false;}
        }
        if(name==='read_document'){
          const {sha256,bytes}=exact.passage_document_revision(input);
          if(bytes>4000000)deny('Document too large');
          const html=store.readDoc(dir,input.id);
          if(crypto.createHash('sha256').update(html).digest('hex')!==sha256)deny('Revision changed');
          return {id:input.id,sha256,text:store.htmlToText(html)};
        }
        if(name==='preview_exact_passage'){
          canWrite(a);
          if(plans.size>=256)deny('Too many proposals');
          const info=exact.preview_exact_passage(input);
          const proposal=randomUUID();
          plans.set(proposal,{proposal,owner:a,agent:a.id,session,state:'preview',input:{...input,proposed_sha256:info.proposed_sha256},expires:Date.now()+300000});
          return {...info,proposal};
        }
        if(input.proposal){
          const p=plans.get(input.proposal);
          if(!p||p.owner!==a||p.session!==session)deny('Unknown proposal');
          if(name==='proposal_status')return summary(p);
          if(!['preview','pending'].includes(p.state))deny('Already handled');
          if(name==='cancel_proposal'){p.state='cancelled';notify();return summary(p);}
          canWrite(a);
          if(p.state!=='preview')return summary(p);
          const revision=exact.passage_document_revision({id:p.input.id});
          if(revision.sha256!==p.input.expected_sha256)deny('Revision changed');
          const html=store.readDoc(dir,p.input.id);
          p.start=html.indexOf(p.input.old_fragment);p.end=p.start+p.input.old_fragment.length;
          for(const q of plans.values())if(q!==p&&['pending','applying'].includes(q.state)&&q.input.id===p.input.id&&q.start<p.end&&p.start<q.end)deny('Passage reserved');
          if(a.mode==='edit')return apply(p,signal);
          p.state='pending';notify();return summary(p);
        }
        if(['get_selection','get_cursor_context'].includes(name)&&!a.share)deny('Selection sharing disabled');
        const result=await ask(name,input,signal);
        if(name==='get_rendered_revision'){
          const target=input.id||result.id;
          const diskSha=!target||result.state==='NON_MANUSCRIPT_VIEW'||result.state==='NO_DOCUMENT'?null:exact.passage_document_revision({id:target}).sha256;
          const win=require('electron').BrowserWindow.fromWebContents(wc); return require('../lib/renderAck.cjs').rendererAck(input,result,diskSha,!!win&&win.isVisible()&&!win.isMinimized());
        }
        if(name==='get_active_document'&&result.id)Object.assign(result,exact.passage_document_revision({id:result.id}));
        return {...result,mode:a.mode,paused};
      };
      const data=await run();
      authorize(a);status=name==='get_rendered_revision'?(data.state||'RENDERER_PENDING'):'ok';if(name==='get_rendered_revision')ackCache.put(data);return data;
    }finally{record(a.id,name,status,Date.now()-start);if(name==='get_rendered_revision')notify();}
  }
  function disconnect(id){
    ackCache.clear();
    const a=agents.get(id);if(!a)return;
    agents.delete(id);a.close();
    for(const p of plans.values())if(p.owner===a&&active(p)&&!p.result)p.state='cancelled';
  }
  async function control({action,agent='codex',mode='propose',share=false,proposal,style}){
    check();sweep();
    if(action==='state')return state();
    if(action==='loadStyle')return {...state(),style:conventions()};
    if(action==='saveStyle'){
      const data=z.object({terms:z.string().max(8000),rules:z.string().max(16000)}).strict().parse(style);
      if(data.terms.split('|').length>300)deny('Too many terms');
      store.writeAtomic(styleFile,JSON.stringify(data));
      return state();
    }
    if(action==='pause'||action==='resume')paused=action==='pause';
    else if(action==='reject'||action==='accept'){
      const p=plans.get(proposal);
      if(!p||p.state!=='pending')deny('Proposal no longer pending');
      if(action==='accept')await apply(p);else p.state='rejected';
    }else if(action==='disconnect')disconnect(agent);
    else if(action==='test'){
      const a=agents.get(agent);if(!a)deny('Offline');
      const start=Date.now(),session=randomUUID();
      await wire.request(a.key,{session,name:'get_editor_state',args:{}});
      a.clients.delete(session);
      record(agent,'test','ok',Date.now()-start);
    }else if(action==='enable'||action==='install'||action==='copy'){
      if(typeof agent!=='string'||(!config.MCP_CLIENTS.some(c=>c.id===agent)&&!/^custom-[a-z0-9_-]{1,32}$/.test(agent)))deny('Invalid client');
      if(action==='install'&&!config.MCP_CLIENTS.some(c=>c.id===agent&&c.kind==='file'))deny('Use private JSON');
      if(!['read','propose','edit'].includes(mode))deny('Invalid mode');
      const file=path.join(profile,'live-'+book+'-'+agent+'.key');
      if(!fs.existsSync(file))fs.writeFileSync(file,crypto.randomBytes(32).toString('hex'),{flag:'wx',mode:0o600});
      const key=fs.readFileSync(file,'utf8');
      if(!/^[a-f0-9]{64}$/.test(key))deny('Invalid key');
      disconnect(agent);
      const a={id:agent,mode,share:share===true,key,clients:new Map(),audit:require('../lib/auditPreuma.cjs').session()};
      a.close=await wire.listen(key,(m,s)=>dispatch(a,m,s));
      if(stopped||!valid()){a.close();deny('Project closed');}
      agents.set(agent,a);
      const entry={command:process.execPath,args:[path.join(appRoot,'mcp','live.mjs')],env:{ELECTRON_RUN_AS_NODE:'1',PNEUMA_LIVE_KEY:key}};
      if(action==='copy')return {...state(),entry};
      if(action==='install'){
        try{config.writeClientConfig(agent,entry);}
        catch(err){disconnect(agent);throw err;}
      }
    }else deny('Invalid action');
    notify();return state();
  }
  return {control,commit,getAck(id,savedSha){if(stopped||!valid())return null;const win=require('electron').BrowserWindow.fromWebContents(wc);return ackCache.get(id,savedSha,!!win&&win.isVisible()&&!win.isMinimized());},reply:({ticket,error,data})=>pending.get(ticket)?.(error,data),
    stop(){stopped=true;for(const id of agents.keys())disconnect(id);for(const done of pending.values())done('Project closed');plans.clear();}};
}
module.exports={createSession};
