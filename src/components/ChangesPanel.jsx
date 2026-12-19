import React, { useEffect, useMemo, useRef, useState } from 'react';
import { dictionaries } from '../lib/i18n.js';
import { compareReadingCheckpoint, makeReadingCheckpoint, planPassageRestore,
  readReadingCheckpoint, saveReadingCheckpoint } from '../lib/readingChanges.js';

const passageName = { added: ['Pasaj adăugat', 'Added passage'], removed: ['Pasaj eliminat', 'Removed passage'], edited: ['Pasaj modificat', 'Edited passage'] };
const previewStyle = { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' };

export default function ChangesPanel({ projectKey, documents = [], ready = true, language, onOpen, onRestore }) {
  // Include the key in state so switching projects never briefly shows the old baseline.
  const en = String(language ?? '').toLowerCase().startsWith('en');
  const dictionary = dictionaries[en ? 'en' : 'ro'];
  const t = key => dictionary[key] ?? key;
  const [stored, setStored] = useState(null);
  const [busy, setBusy] = useState(false);
  const action = useRef(false);
  const [notice, setNotice] = useState('');
  const [confirm, setConfirm] = useState(null);

  useEffect(() => {
    let live = true;
    if (!projectKey) return undefined;
    setNotice('');
    setConfirm(null);
    readReadingCheckpoint(projectKey).then(
      (checkpoint) => { if (live) setStored({ key: projectKey, checkpoint }); },
      () => { if (live) setStored({ key: projectKey, error: 'Reperul de lectură din acest profil este indisponibil.' }); },
    );
    return () => { live = false; };
  }, [projectKey]);

  const baseline = stored?.key === projectKey ? stored : null;
  const { rows, invalid } = useMemo(() => {
    if (!baseline?.checkpoint || !ready) return { rows: [] };
    try { return { rows: compareReadingCheckpoint(baseline.checkpoint, documents) }; }
    catch (e) { return { rows: [], invalid: e.message }; }
  }, [baseline, documents, ready]);

  async function mark() {
    if (action.current || !ready || !baseline || baseline.error || documents.some(d => d.dirty)) return;
    action.current = true;
    setBusy(true);
    setNotice('');
    setConfirm(null);
    try {
      const checkpoint = makeReadingCheckpoint(documents);
      await saveReadingCheckpoint(projectKey, checkpoint);
      setStored(prev => prev?.key === projectKey ? { key: projectKey, checkpoint } : prev);
      setNotice(t('ui.readingChanges.saved'));
    } catch { setNotice('Reperul nu a fost salvat. Cel anterior rămâne neschimbat.'); }
    finally { action.current = false; setBusy(false); }
  }

  async function restore(row, passage) {
    if (action.current || !onRestore) return;
    const plan = planPassageRestore(row, passage);
    if (!plan) { setNotice('Pasajul nu mai poate fi restaurat din această versiune.'); return; }
    action.current = true;
    setBusy(true);
    setConfirm(null);
    setNotice('');
    try {
      const result = await onRestore(plan);
      if (result !== true && result?.ok !== true) {
        setNotice(result?.reason || 'Versiunea s-a schimbat sau editorul are modificări nesalvate. Pasajul a rămas neatins.');
      } else {
        setNotice(t('ui.readingChanges.restored'));
      }
    } catch (e) { setNotice(e?.message || 'Restaurarea nu a fost confirmată.'); }
    finally { action.current = false; setBusy(false); }
  }

  const dirty = documents.some(d => d.dirty);
  const status = notice || baseline?.error || invalid || (!projectKey ? t('ui.readingChanges.openProject') :
    !ready || !baseline ? t('ui.readingChanges.loading') :
      !baseline.checkpoint ? t('ui.readingChanges.noCheckpoint') :
        rows.length === 0 ? t('ui.readingChanges.unchanged') :
          rows.length + (rows.length === 1 ? t('ui.readingChanges.changedOne') : t('ui.readingChanges.changedMany')));

  return (
    <section data-reading-changes-panel aria-label={t('ui.readingChanges.title')}>
      <h2>{t('ui.readingChanges.title')}</h2>
      <p>{t('ui.readingChanges.description')}</p>
      {baseline?.checkpoint && <p>Reper: {new Date(baseline.checkpoint.markedAt).toLocaleString(en ? 'en-US' : 'ro-RO')}</p>}
      <button type="button" data-reading-changes-mark disabled={busy || dirty || !ready || !baseline || Boolean(baseline.error)} onClick={mark}>
        {t('ui.readingChanges.markRead')}
      </button>
      {dirty && <p>{t('ui.readingChanges.saveFirst')}</p>}
      <p role="status" data-reading-changes-status>{status}</p>
      {rows.map(row => (
        <article key={row.id} data-reading-changes-document={row.id}>
          <h3>{row.title || 'Document fără titlu'}</h3>
          {row.kind === 'new-document' && <p>{t('ui.readingChanges.newDoc')}</p>}
          {row.kind === 'removed-document' && <p>{t('ui.readingChanges.removedDoc')}</p>}
          {row.titleChanged && <p>Titlu anterior: {row.previousTitle || 'Document fără titlu'}</p>}
          {row.ambiguous && <p>{t('ui.readingChanges.unsafeStructure')}</p>}
          {row.dirty && <p>{t('ui.readingChanges.restoreDirty')}</p>}
          {row.passages.map(p => {
            const id = row.id + ':' + p.key;
            const asking = confirm?.id === id && confirm.expectedHtml === row.currentHtml;
            return (
              <section key={p.key} data-reading-changes-passage aria-label={passageName[p.kind][Number(en)]}>
                <h4>{passageName[p.kind][Number(en)]}</h4>
                <p>{t('ui.readingChanges.before')}</p>
                <div data-reading-changes-before style={previewStyle}>{p.beforeText || (p.beforeHtml ? 'Doar formatare sau element fără text' : 'Pasaj absent')}</div>
                <p>{t('ui.readingChanges.after')}</p>
                <div data-reading-changes-after style={previewStyle}>{p.afterText || (p.afterHtml ? 'Doar formatare sau element fără text' : 'Pasaj absent')}</div>
                {onOpen && p.anchor
                  ? <button type="button" data-reading-changes-open onClick={() => onOpen({ id: row.id, anchor: p.anchor, expectedHtml: row.currentHtml })}>
                      {p.anchor.contextOnly ? t('ui.readingChanges.openContext') : t('ui.readingChanges.openPassage')}
                    </button>
                  : <p>{t('ui.readingChanges.noUniqueAnchor')}</p>}
                {onRestore && <button type="button" data-reading-changes-restore disabled={busy || row.dirty} onClick={() => {
                  setConfirm({ id, expectedHtml: row.currentHtml });
                  setNotice('');
                }}>{t('ui.readingChanges.restore')}</button>}
                {asking && <div>
                  <p>{t('ui.readingChanges.restoreWarning')}</p>
                  <button type="button" data-reading-changes-confirm disabled={busy || row.dirty} onClick={() => restore(row, p)}>{t('ui.readingChanges.confirmRestore')}</button>
                  <button type="button" onClick={() => setConfirm(null)}>{t('ui.readingChanges.cancel')}</button>
                </div>}
              </section>
            );
          })}
        </article>
      ))}
    </section>
  );
}
