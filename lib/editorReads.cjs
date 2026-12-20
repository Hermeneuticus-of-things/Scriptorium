const fs=require('node:fs');
const path=require('node:path');
const store=require('./store.cjs');

// Leave worker capacity for saves. Manuscript requests precede background note reads.
function editorReads(read=fs.promises.readFile){
  const waits=[[],[]],running=new Set(),versions=new Map();
  const stats={completed:0,slow:0,maxMs:0,errors:0};
  function pump(){
    while(running.size<3&&(waits[0].length||waits[1].length)){
      const job=waits[0].shift()||waits[1].shift();
      running.add(job);
      execute(job).then(job.resolve,err=>{stats.errors++;job.reject(err);}).finally(()=>{
        running.delete(job);pump();
      });
    }
  }
  async function execute(job){
    const {file,controller}=job;
    const timeout=setTimeout(()=>controller.abort(),15000);
    try{
      for(let attempt=0;attempt<3;attempt++){
        const stamp=versions.get(file);
        let html;
        try{html=await read(file,{encoding:'utf8',signal:controller.signal});}
        catch(e){if(e.code!=='ENOENT')throw e;html='';}
        controller.signal.throwIfAborted();
        if(stamp!==versions.get(file))continue;
        const ms=Date.now()-job.start;
        stats.completed++;stats.maxMs=Math.max(ms,stats.maxMs);
        if(ms>=100)stats.slow++;
        return html;
      }
      throw Error('Document changed while loading');
    }finally{
      clearTimeout(timeout);
      if(![...running].some(j=>j!==job&&j.file===file))versions.delete(file);
    }
  }
  return {
    stats:()=>({...stats,queued:waits[0].length+waits[1].length,reading:running.size}),
    changed(file){if([...running].some(j=>j.file===file))versions.set(file,Symbol());},
    cancel(owner){
      for(const q of waits)for(let i=q.length-1;i>=0;i--)if(q[i].owner===owner)q.splice(i,1)[0].reject(Error('Project closed'));
      for(const job of running)if(job.owner===owner)job.controller.abort();
    },
    load(owner,dir,id,kind){
      store.checkId(id);
      const file=path.join(dir,kind==='notes'?'notes':'docs',id+'.html');
      return new Promise((resolve,reject)=>{
        waits[kind==='notes'?1:0].push({owner,file,resolve,reject,controller:new AbortController(),start:Date.now()});pump();
      });
    }
  };
}
module.exports={editorReads};
