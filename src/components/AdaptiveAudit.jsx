import { uiLocale } from '../lib/i18n.js';
import React, { useEffect, useState } from 'react';

export function useCalibration(dir) {
  const [state, set] = useState(null);
  useEffect(() => {
    let current = true;
    set(null);
    if (dir && window.api?.adaptiveAudit) {
      window.api.adaptiveAudit(dir, 'resolve', {}).then(
        result => current && set({ dir, ...result }),
        error => current && set({ dir, error: error.message })
      );
    }
    return () => { current = false; };
  }, [dir]);
  return state?.dir === dir ? { ...state, refresh: value => set(previous=>previous?.dir===dir ? {dir,...value} : previous) } : null;
}

export default function AdaptiveAudit({ calibration }) {
  const en = uiLocale().startsWith('en');
  const [result, set] = useState(null);
  const [draft, update] = useState(null);
  const [notice, tell] = useState('');
  const [error, fail] = useState('');
  const [busy, wait] = useState(false);
  const [limit, show] = useState(10);
  if (!calibration) return null;
  const { dir, saved = {} } = calibration;
  const options = draft ?? saved;
  const valid = options.sentenceWords === undefined || (Number.isInteger(options.sentenceWords) && options.sentenceWords >= 5 && options.sentenceWords <= 200);
  function change(name, value) {
    const next = {...options};
    if (value === '') delete next[name];
    else next[name] = name === 'sentenceWords' ? Number(value) : value;
    update(next); set(null); tell(''); fail('');
  }
  async function save(next) {
    wait(true); tell(''); fail('');
    try {
      await window.api.adaptiveAudit(dir,'saveProfile',next);
      const fresh = await window.api.adaptiveAudit(dir,'resolve',{});
      calibration.refresh(fresh); set(null); update(null);
      tell(Object.keys(next).length ? (en?'Saved for this book':'Salvat pentru această carte') : (en?'Automatic calibration restored':'Calibrare automată restabilită'));
    } catch (e) { fail(e.message); }
    finally {wait(false);}
  }
  const p = (result || calibration).profile;
  async function run() {
    wait(true);
    show(10);
    fail(''); tell('');
    try { set(await window.api.adaptiveAudit(dir, 'preview', options)); }
    catch (e) { fail(e.message); }
    finally { wait(false); }
  }
  return <details data-adaptive-audit="" style={{maxHeight:'30vh',overflow:'auto'}}>
    <summary>Audit Preuma · {p?.genre || (en?'unavailable':'indisponibil')}</summary>
    {p && <p>{en ? p.evidence.dialogue+' dialogue blocks, '+p.evidence.explanation+' explanatory clues, '+p.evidence.firstPersonMarkers+' first-person markers' : p.reason}. {en?'Language':'Limbă'} {p.language} · {en?'confidence':'încredere'} {p.confidence} · {en?'threshold':'prag'} {p.sentenceWords} {en?'words':'cuvinte'}</p>}
    <select aria-label={en?'Audit Preuma profile':'Profil Audit Preuma'} disabled={busy} value={options.genre || ''} onChange={e=>change('genre',e.target.value)}>
      <option value="">{en?'Automatic':'Automat'}</option><option value="fiction">{en?'Fiction':'Ficțiune'}</option>
      <option value="expository">{en?'Expository':'Explicativ'}</option><option value="general">General</option>
    </select>
    <label>{en?'Language':'Limbă'} <select disabled={busy} value={options.language || ''} onChange={e=>change('language',e.target.value)}>
      <option value="">{en?'Automatic':'Automat'}</option><option value="ro">RO</option><option value="en">EN</option><option value="und">{en?'Mixed':'Mixtă'}</option>
    </select></label>
    <label>{en?'Sentence threshold':'Prag de cuvinte'} <input type="number" min="5" max="200" placeholder="Auto" disabled={busy} value={options.sentenceWords??''} onChange={e=>change('sentenceWords',e.target.value)}/></label>
    {!valid && <span role="alert">5–200</span>}
    <button type="button" disabled={busy||!valid||!draft} onClick={()=>save(options)}>{en?'Save for this book':'Salvează pentru carte'}</button>
    <button type="button" disabled={busy} onClick={()=>save({})}>{en?'Reset profile':'Resetează profilul'}</button>
    <button type="button" disabled={busy||!valid} onClick={run}>{en?'Review saved manuscript':'Analizează manuscrisul salvat'}</button>
    <p role="status">{error || calibration.error || notice || (draft && (en?'Unsaved preview':'Reglaje nesalvate'))}</p>
    {(result || calibration).chapters?.length>0 && <details className="audit-chapters">
      <summary>{en?'Chapter profiles':'Profiluri pe capitole'}</summary>
      {(result || calibration).chapters.map(c=><p key={c.id}><b>{c.title}</b> · {c.profile.genre} · {c.profile.language} · {c.profile.sentenceWords} {en?'words':'cuvinte'} · {c.source==='book'?(en?'book profile, short sample':'profilul cărții, eșantion scurt'):(en?'chapter':'capitol')} ({c.local.segments})</p>)}
    </details>}
    {result?.coverage && <>
      <p>{result.coverage.documents} {en?'documents':'documente'} · {result.coverage.segments} {en?'segments':'segmente'} · v{result.version}. {en?'Review cues.':'Indicii de recitit.'}</p>
      {result.probes.map(x => <span key={x.criterion}>{x.criterion} ({x.status}) {x.signals} · </span>)}
      {result.findings.slice(0,limit).map((x,i) => <AuditFinding key={i} item={x}/>)}
      {limit < result.findings.length && <button onClick={() => show(limit+10)}>{en?'More':'Mai multe'}</button>}
    </>}
  </details>;
}

export function AuditFinding({item:x}) {
  const pair=x.comparison;
  const en=uiLocale().startsWith('en');
  return <article className="audit-finding">
    <strong>{x.criterion}</strong> · {x.title} · {x.profile.genre} · {x.sentence ? 'segment '+x.sentence : (en?'opening':'început')}
    {pair && <blockquote>{en?'Earlier':'Anterior'} · {pair.title} · {pair.sentence} · {pair.previous}</blockquote>}
    <p>„{x.passage}”{x.truncated?'…':''}</p>
    {pair && <p>{pair.added.length>0 && <span>+ {pair.added.join(', ')} </span>}{pair.removed.length>0 && <span>− {pair.removed.join(', ')}</span>}</p>}
    <p>{x.evidence}. {x.missing}</p>
  </article>;
}
