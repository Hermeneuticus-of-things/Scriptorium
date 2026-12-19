import React, { useMemo, useRef, useState } from 'react';
import { dictionaries } from '../lib/i18n.js';
import { createObservation, parseAuditJsonl, reanchorObservation, resolvePassage, reviewObservation } from '../lib/passageAudit.js';

const labelFor = {
  missing: 'ui.passageAudit.missing',
  ambiguous: 'ui.passageAudit.ambiguous',
  context_changed: 'ui.passageAudit.contextChanged',
  unavailable: 'ui.passageAudit.unavailable',
};
const decisions = { open: 'ui.passageAudit.open', corrected: 'ui.passageAudit.corrected', kept: 'ui.passageAudit.kept' };

const queueLabels = {
  ro: { title: 'Coadă de revizie', all: 'Toate', open: 'Deschise', recheck: 'De reverificat', closed: 'Închise',
    filters: 'Starea observațiilor', empty: 'Nicio observație în această categorie.', loading: 'Se încarcă textele pentru verificarea ancorelor.',
    return: 'Înapoi la lectură', add: 'Adaugă sau importă o observație', reason: 'Motivul observației' },
  en: { title: 'Review queue', all: 'All', open: 'Open', recheck: 'Needs recheck', closed: 'Closed',
    filters: 'Observation status', empty: 'No observations in this category.', loading: 'Loading documents to verify passage anchors.',
    return: 'Back to reading', add: 'Add or import an observation', reason: 'Reason for the observation' },
};
const filters = ['all', 'open', 'recheck', 'closed'];

export function observationQueue(entries, documents) {
  const docs = new Map(documents.map(doc => [doc.id, doc]));
  const counts = { all: entries.length, open: 0, recheck: 0, closed: 0 };
  const rows = entries.map(row => {
    const doc = docs.get(row.docId);
    const resolved = resolvePassage(row, doc);
    // Staleness belongs to the actual anchor, not edits elsewhere in a document.
    const state = resolved.state !== 'anchored' ? 'recheck' : ['corrected', 'kept'].includes(row.decision) ? 'closed' : 'open';
    counts[state]++;
    return { row, doc, resolved, state };
  });
  return { counts, rows };
}

const stack = { display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 };
const actions = { display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' };

export default function PassageAuditPanel({
  entries = [], documents = [], activeDocumentId, selection, onChange, onNavigate,
  ready = true, canReturn = false, onReturn, language = 'ro',
}) {
  const dictionary = dictionaries[String(language).toLowerCase().startsWith('en') ? 'en' : 'ro'];
  const t = key => dictionary[key] ?? key;
  const latest = useRef({ entries, documents, onChange });
  latest.current = { entries, documents, onChange };
  const labels = queueLabels[String(language).toLowerCase().startsWith('en') ? 'en' : 'ro'];
  const [filter, setFilter] = useState('all');
  const { counts, rows } = useMemo(() => observationQueue(entries, documents), [entries, documents]);
  const visible = filter === 'all' ? rows : rows.filter(row => row.state === filter);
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
    if (file.size > 512 * 1024) { setError(t('ui.passageAudit.tooLarge')); return; }
    try {
      const raw = await file.text();
      const current = latest.current;
      const incoming = parseAuditJsonl(raw, current.documents);
      if (!incoming.length) throw new Error(t('ui.passageAudit.emptyImport'));
      current.onChange([...current.entries, ...incoming]);
      setError('');
    } catch (e) { setError(e?.message || 'Importul nu a reușit.'); }
  };
  return (
    <section aria-label={t('ui.passageAudit.title')} data-testid="passage-audit-panel" style={stack}>
      <header style={actions}>
        <strong>{labels.title}</strong>
        {canReturn && onReturn && <button type="button" onClick={onReturn} data-review-queue-return>{labels.return}</button>}
      </header>
      <div role="group" aria-label={labels.filters} style={actions}>
        {filters.map(key => <button type="button" aria-pressed={filter === key} data-review-queue-filter={key}
          disabled={!ready} onClick={() => setFilter(key)} key={key}>{labels[key]}{ready ? ' (' + counts[key] + ')' : ''}</button>)}
      </div>
      {!ready && <p role="status">{labels.loading}</p>}
      <details>
        <summary>{labels.add}</summary>
        <form onSubmit={submit} style={stack}>
          <span>{selection?.quote ? t('ui.passageAudit.selection') : t('ui.passageAudit.selectInstruction')}</span>
          {selection?.quote && <blockquote style={{ margin: 0, overflowWrap: 'anywhere' }}>{selection.quote.slice(0, 260)}</blockquote>}
          <label style={stack}>{t('ui.passageAudit.observation')}
            <textarea value={note} onChange={e => setNote(e.target.value)} maxLength={4000} rows={3} />
          </label>
          <label style={stack}>{t('ui.passageAudit.evidence')}
            <textarea value={evidence} onChange={e => setEvidence(e.target.value)} maxLength={4000} rows={2} />
          </label>
          <div style={actions}>
            <button type="submit" disabled={!ready || !active || !selection?.quote || !note.trim()}>{t('ui.passageAudit.add')}</button>
            <label title={t('ui.passageAudit.importTip')}>
              {t('ui.passageAudit.import')} <input aria-label={t('ui.passageAudit.import')} type="file" accept=".jsonl,application/x-ndjson" onChange={importFile} />
            </label>
          </div>
        </form>
      </details>
      {error && <p role="alert">{error}</p>}
      {ready && !visible.length && <p role="status">{labels.empty}</p>}
      {ready && <ol aria-label={t('ui.passageAudit.observations')} style={{ ...stack, marginBlock: 0, paddingInlineStart: 20 }}>
        {visible.map(({ row, doc, resolved, state }) => {
          const live = resolved.state === 'anchored';
          const stale = !live && resolved.state !== 'unavailable';
          const canReanchor = stale && activeDocumentId === row.docId && Boolean(selection?.quote);
          return (
            <li key={row.id} data-review-queue-state={state} style={{ overflowWrap: 'anywhere' }}>
              <p><strong>{doc?.title || row.docId}</strong> · {t(labelFor[resolved.state] || decisions[row.decision] || decisions.open)}</p>
              <blockquote style={{ margin: 0 }}>„{row.quote}”</blockquote>
              <p aria-label={labels.reason}>{row.note}</p>
              {row.evidence && <p style={{ whiteSpace: 'pre-wrap' }}><strong>{t('ui.passageAudit.evidence')}</strong>{'\n'}{row.evidence}</p>}
              {stale && row.decision !== 'open' && <p>{t('ui.passageAudit.previousDecision')}{t(decisions[row.decision])}.</p>}
              <div style={actions}>
                <button type="button" disabled={!live || !onNavigate} onClick={() => onNavigate?.({
                  docId: row.docId, quote: row.quote, prefix: row.prefix, suffix: row.suffix,
                  start: resolved.start, end: resolved.end,
                })}>{t('ui.passageAudit.goToPassage')}</button>
                <button type="button" disabled={!live || row.decision === 'corrected'} onClick={() => perform(() => replace(reviewObservation(row, 'corrected', doc)))}>{t('ui.passageAudit.corrected')}</button>
                <button type="button" disabled={!live || row.decision === 'kept'} onClick={() => perform(() => replace(reviewObservation(row, 'kept', doc)))}>{t('ui.passageAudit.keep')}</button>
                {row.decision !== 'open' && live && <button type="button" onClick={() => perform(() => replace(reviewObservation(row, 'open', doc)))}>{t('ui.passageAudit.reopen')}</button>}
                {canReanchor && <button type="button" onClick={() => perform(() => replace(reanchorObservation(row, selection, active)))}>{t('ui.passageAudit.reanchor')}</button>}
              </div>
            </li>
          );
        })}
      </ol>}
    </section>
  );
}
