import React,{useEffect,useState} from 'react';
const clients={codex:'Codex',claudeDesktop:'Claude Desktop',cursor:'Cursor',vscode:'VS Code',gemini:'Gemini CLI',opencode:'OpenCode',windsurf:'Windsurf',other:'MCP · stdio'};
export default function LiveSettings({api,dir,english}){
  const [agent,pick]=useState('codex'),[mode,choose]=useState('propose'),[share,allow]=useState(false);
  const [custom,nameClient]=useState('agent');
  const client=agent==='other'?'custom-'+custom:agent;
  const [style,edit]=useState({rules:'',terms:''});
  const [state,set]=useState(null),[msg,say]=useState(''),[busy,wait]=useState(false);
  const l=(ro,en)=>english?en:ro;
  useEffect(()=>{
    if(!dir||!api.liveControl)return;
    let active=true;
    const poll=()=>api.liveControl(dir,{action:'state'}).then(s=>active&&set(s)).catch(e=>active&&say(e.message));
    api.liveControl(dir,{action:'loadStyle'}).then(s=>active&&edit(s.style)).catch(e=>active&&say(e.message));
    poll();const timer=setInterval(poll,2500);
    return ()=>{active=false;clearInterval(timer);};
  },[api,dir]);
  if(!dir||!api.liveControl)return <p>{l('Deschide un proiect în aplicația desktop.','Open a project in the desktop app.')}</p>;
  const run=async action=>{
    wait(true);say('');
    try{
      const {entry,...s}=await api.liveControl(dir,{action,agent:client,mode,share,style:action==='saveStyle'?style:undefined});
      set(s);
      if(entry)await navigator.clipboard.writeText(JSON.stringify({mcpServers:{pneuma:entry}},null,2));
      say(action==='copy'?l('Configurare privată copiată. Protejează cheia.','Private configuration copied. Protect the key.'):
        action==='install'?l('Configurare salvată. Reconectează clientul MCP.','Configuration saved. Reconnect your MCP client.'):l('Operație încheiată.','Done.'));
    }catch(e){say(e.message);}finally{wait(false);}
  };
  const button=(action,ro,en)=><button type="button" disabled={busy} onClick={()=>run(action)}>{l(ro,en)}</button>;
  const current=state?.agents?.find(a=>a.agent===client);
  const modes={read:l('Doar citire','Read only'),propose:l('Propuneri','Proposals'),edit:l('Editare autorizată','Authorized editing')};
  return <section className="live-settings" aria-label="MCP Live" data-setting-id="mcp.connection">
    <strong>{l('Conexiuni MCP','MCP connections')} · {dir.split(/[\\/]/).pop()}</strong>
    <p>{l('Acces numai în sesiunea acestui proiect. Clientul poate citi manuscrisul salvat și poate trimite date furnizorului său.','Access lasts for this open project session. The client can read the saved manuscript and may send data to its provider.')}</p>
    <div className="live-row">
      <select data-setting-id="mcp.client" aria-label="Client MCP" value={agent} onChange={e=>{pick(e.target.value);choose('propose');allow(false);say('');}}>
        {Object.entries(clients).map(([v,n])=><option key={v} value={v}>{n}</option>)}
      </select>
      {agent==='other'&&<input aria-label="Agent ID" maxLength={32} placeholder="Agent ID" value={custom} onChange={e=>nameClient(e.target.value.replace(/[^a-z0-9_-]/gi,'').toLowerCase())}/>}
      <select data-setting-id="mcp.permissions" aria-label={l('Permisiuni','Permissions')} value={mode} onChange={e=>choose(e.target.value)}>
        {Object.entries(modes).map(([v,n])=><option key={v} value={v}>{n}</option>)}
      </select>
    </div>
    <label data-setting-id="mcp.share"><input type="checkbox" checked={share} onChange={e=>allow(e.target.checked)}/> {l('Partajează selecția și contextul cursorului, inclusiv textul nesalvat','Share selection and cursor context, including unsaved text')}</label>
    {mode==='edit'&&<strong>{l('Modificările verificate se salvează fără aprobare individuală.','Verified edits are saved without individual approval.')}</strong>}
    <div className="live-row" data-setting-id="mcp.enable">
      {button('enable',current?'Repornește și aplică accesul':'Activează','Enable / restart')}
      {agent!=='other'&&button('install','Activează și configurează clientul','Enable and configure client')}
      {button('copy','Activează și copiază JSON privat','Enable and copy private JSON')}
    </div>
    {current&&<div className="live-row">{button('test','Testează','Test')}{button('disconnect','Deconectează','Disconnect')}</div>}
    {state&&<>
      {state.agents.length===0&&<span>{l('Deconectat','Disconnected')}</span>}
      {state.agents.map(a=><div key={a.agent}>{clients[a.agent]||a.agent.slice(7)} · {modes[a.mode]} · {a.share?l('selecție partajată','selection shared'):l('selecție privată','selection private')} · {a.clients.join(', ')||l('așteaptă clientul','waiting for client')}</div>)}
      {state.agents.length>0&&button(state.paused?'resume':'pause',state.paused?'Reia scrierea':'Suspendă toate scrierile MCP',state.paused?'Resume writes':'Pause all MCP writes')}
      <details><summary>{l('Diagnostic local și activitate','Local diagnostics and activity')}</summary>
        <p>{l('Citiri','Reads')} {state.reads.completed} · {l('În așteptare','Queued')} {state.reads.queued} · Max {state.reads.maxMs} ms · {l('Erori','Errors')} {state.reads.errors}</p>
        {state.events.map((e,i)=><div key={i}>{e.time.slice(11,19)} UTC · {e.agent} · {e.action} · {e.status} · {e.ms} ms</div>)}
      </details>
    </>}
    <details>
      <summary>{l('Convenții și terminologie pentru această carte','Book conventions and terminology')}</summary>
      <p>{l('Disponibile tuturor clienților Live autorizați. Golește câmpurile și salvează pentru resetare.','Shared with authorized Live clients. Clear and save to reset.')}</p>
      <label>{l('Reguli editoriale','Editing rules')}<textarea rows={4} maxLength={16000} value={style.rules} onChange={e=>edit({...style,rules:e.target.value})}/></label>
      <label>{l('Câte un termen pe rând, în formatul preferat | variantă | variantă','One term per line, preferred | variant | variant')}<textarea rows={4} maxLength={8000} value={style.terms} onChange={e=>edit({...style,terms:e.target.value})}/></label>
      {button('saveStyle','Salvează convențiile','Save conventions')}
    </details>
    <div role="status">{msg}</div>
  </section>;
}
