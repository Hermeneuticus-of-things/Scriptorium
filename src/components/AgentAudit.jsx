import { AuditFinding } from './AdaptiveAudit.jsx';
import { uiLocale } from '../lib/i18n.js';
import React, {useState} from 'react';

export default function AgentAudit({api,dir}) {
  const en = uiLocale().startsWith('en');
  const [report,set] = useState(null);
  const [busy,wait] = useState(false);
  const invoke = (tool,args={})=>api.runAi({action:'audit_preuma',dir,tool,args});
  async function run(more=false) {
    wait(true);
    try {
      const summary=more?report:await invoke('audit_run');
      const page=await invoke('audit_findings',{reportId:summary.reportId,offset:more?summary.next:0});
      set({...summary,...page,findings:[...(summary.findings||[]),...page.findings]});
    } catch(e) {set({error:e.message});}
    finally {wait(false);}
  }
  return <section className="agent-audit">
    <button type="button" disabled={busy} onClick={()=>run()}>Audit Preuma</button> · {en?'local, saved manuscript':'local, manuscris salvat'}
    {report?.error && <p role="alert">{report.error}</p>}
    {report?.profile && <div tabIndex={0} className="ai-stream">
      <strong>{report.profile.genre} · {report.profile.confidence} · v{report.version}</strong>
      <p>{report.profile.reason}</p>
      {report.findings.map((f,i)=><AuditFinding key={i} item={f}/>)}
      {report.next!=null && <button type="button" disabled={busy} onClick={()=>run(true)}>{en?'More':'Mai multe'}</button>}
    </div>}
  </section>;
}
