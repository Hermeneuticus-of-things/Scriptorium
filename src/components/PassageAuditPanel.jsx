import React, { useRef, useState } from 'react';
import { createObservation, parseAuditJsonl, reanchorObservation, resolvePassage, reviewObservation } from '../lib/passageAudit.js';

const labelFor = {
  missing: 'De reverificat: pasajul s-a schimbat sau lipsește',
  ambiguous: 'De reverificat: apariții multiple',
  context_changed: 'De reverificat: contextul ancorei a dispărut',
  unavailable: 'Textul nu este încă disponibil pentru verificare',
};
const decisions = { open: 'Deschisă', corrected: 'Corectată', kept: 'Formulare păstrată' };
const english = {
  "Audit la pasaj": "Passage audit",
  "Selecție din documentul curent": "Selection from the current document",
  "Selectează în editor pasajul de verificat.": "Select the passage in the editor.",
  "Observație": "Observation",
  "Dovada cerută": "Evidence required",
  "Adaugă observația": "Add observation",
  "Import local JSONL": "Import local JSONL",
  "Observații": "Observations",
  "Decizie anterioară: ": "Previous decision: ",
  "Mergi la pasaj": "Go to passage",
  "Corectată": "Corrected",
  "Păstrează formularea": "Keep wording",
  "Redeschide": "Reopen",
  "Leagă de selecția curentă": "Attach to current selection",
  "De reverificat: pasajul s-a schimbat sau lipsește": "Review required: passage changed or missing",
  "De reverificat: apariții multiple": "Review required: multiple matches",
  "De reverificat: contextul ancorei a dispărut": "Review required: anchor context is missing",
  "Textul nu este încă disponibil pentru verificare": "Document text unavailable",
  "Deschisă": "Open",
  "Formulare păstrată": "Wording kept",
  "Fișierul depășește 512 KiB.": "File exceeds 512 KiB.",
  "Fișierul nu conține observații.": "File contains no observations.",
  "Operația nu a reușit.": "The action failed.",
  "Importul nu a reușit.": "Import failed."
};
const stack = { display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 };
const actions = { display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' };

export default function PassageAuditPanel({
  entries = [], documents = [], activeDocumentId, selection, onChange, onNavigate, language = 'ro',
}) {
  const t = value => String(language).startsWith('en') ? english[value] || value : value;
  const latest = useRef({ entries, documents, onChange });
  latest.current = { entries, documents, onChange };
  const [note, setNote] = useState('');
  const [evidence, setEvidence] = useState('');
  const [error, setError] = useState('');
  const active = documents.find(d => d.id === activeDocumentId);
  const replace = row => onChange(entries.map(current => current.id === row.id ? row : current));
  const perform = action => {
    try { action(); setError(''); }
    catch (e) { setError(e?.message || 'Operația nu a reușit.'); }
  };
  const submit = e => {
    e.preventDefault();
    perform(() => {
      onChange([...entries, createObservation({ ...selection, docId: activeDocumentId, note, evidence }, active)]);
      setNote('');
      setEvidence('');
    });
  };
  const importFile = async e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 512 * 1024) { setError(t('Fișierul depășește 512 KiB.')); return; }
    try {
      const raw = await file.text();
      const current = latest.current;
      const incoming = parseAuditJsonl(raw, current.documents);
      if (!incoming.length) throw new Error(t('Fișierul nu conține observații.'));
      current.onChange([...current.entries, ...incoming]);
      setError('');
    } catch (e) { setError(e?.message || 'Importul nu a reușit.'); }
  };
  return (
    <section aria-label={t('Audit la pasaj')} data-testid="passage-audit-panel" style={stack}>
      <form onSubmit={submit} style={stack}>
        <strong>{t('Audit la pasaj')}</strong>
        <span>{selection?.quote ? t('Selecție din documentul curent') : t('Selectează în editor pasajul de verificat.')}</span>
        {selection?.quote && <blockquote style={{ margin: 0, overflowWrap: 'anywhere' }}>{selection.quote.slice(0, 260)}</blockquote>}
        <label style={stack}>{t('Observație')}
          <textarea value={note} onChange={e => setNote(e.target.value)} maxLength={4000} rows={3} />
        </label>
        <label style={stack}>{t('Dovada cerută')}
          <textarea value={evidence} onChange={e => setEvidence(e.target.value)} maxLength={4000} rows={2} />
        </label>
        <div style={actions}>
          <button type="submit" disabled={!active || !selection?.quote || !note.trim()}>{t('Adaugă observația')}</button>
          <label title="JSONL: un obiect pe linie cu docId, quote, note; prefix, suffix, evidence și version sunt opționale. Karma: doc, sentence, questions, version, state=OPEN.">
            {t('Import local JSONL')} <input aria-label={t('Import local JSONL')} type="file" accept=".jsonl,application/x-ndjson" onChange={importFile} />
          </label>
        </div>
      </form>
      {error && <p role="alert">{error}</p>}
      <ol aria-label={t('Observații')} style={{ ...stack, paddingInlineStart: 20 }}>
        {entries.map(row => {
          const doc = documents.find(d => d.id === row.docId);
          const resolved = resolvePassage(row, doc);
          const live = resolved.state === 'anchored';
          const stale = !live && resolved.state !== 'unavailable';
          const canReanchor = stale && activeDocumentId === row.docId && Boolean(selection?.quote);
          return (
            <li key={row.id} style={{ overflowWrap: 'anywhere' }}>
              <p><strong>{doc?.title || row.docId}</strong> · {t(labelFor[resolved.state] || decisions[row.decision] || decisions.open)}</p>
              <blockquote style={{ margin: 0 }}>„{row.quote}”</blockquote>
              <p>{row.note}</p>
              {row.evidence && <p style={{ whiteSpace: 'pre-wrap' }}><strong>{t('Dovada cerută')}</strong>{'\n'}{row.evidence}</p>}
              {stale && row.decision !== 'open' && <p>{t('Decizie anterioară: ')}{t(decisions[row.decision])}.</p>}
              <div style={actions}>
                <button type="button" disabled={!live || !onNavigate} onClick={() => onNavigate?.({
                  docId: row.docId, quote: row.quote, prefix: row.prefix, suffix: row.suffix,
                  start: resolved.start, end: resolved.end,
                })}>{t('Mergi la pasaj')}</button>
                <button type="button" disabled={!live || row.decision === 'corrected'} onClick={() => perform(() => replace(reviewObservation(row, 'corrected', doc)))}>{t('Corectată')}</button>
                <button type="button" disabled={!live || row.decision === 'kept'} onClick={() => perform(() => replace(reviewObservation(row, 'kept', doc)))}>{t('Păstrează formularea')}</button>
                {row.decision !== 'open' && live && <button type="button" onClick={() => perform(() => replace(reviewObservation(row, 'open', doc)))}>{t('Redeschide')}</button>}
                {canReanchor && <button type="button" onClick={() => perform(() => replace(reanchorObservation(row, selection, active)))}>{t('Leagă de selecția curentă')}</button>}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
