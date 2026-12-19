import React, { useEffect, useMemo, useRef, useState } from 'react';
import { compareReadingCheckpoint, makeReadingCheckpoint, planPassageRestore,
  readReadingCheckpoint, saveReadingCheckpoint } from '../lib/readingChanges.js';

const passageName = { added: ['Pasaj adăugat', 'Added passage'], removed: ['Pasaj eliminat', 'Removed passage'], edited: ['Pasaj modificat', 'Edited passage'] };
const previewStyle = { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' };

export default function ChangesPanel({ projectKey, documents = [], ready = true, language, onOpen, onRestore }) {
  // Include the key in state so switching projects never briefly shows the old baseline.
  const en = String(language ?? '').toLowerCase().startsWith('en');
  const t = (ro, english) => en ? english : ro;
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
      setNotice(t('Am salvat reperul de lectură.', 'Reading checkpoint saved.'));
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
        setNotice(t('Pasaj restaurat. Reperul de lectură a rămas neschimbat.', 'Passage restored. The checkpoint is unchanged.'));
      }
    } catch (e) { setNotice(e?.message || 'Restaurarea nu a fost confirmată.'); }
    finally { action.current = false; setBusy(false); }
  }

  const dirty = documents.some(d => d.dirty);
  const status = notice || baseline?.error || invalid || (!projectKey ? t('Deschide un proiect.', 'Open a project.') :
    !ready || !baseline ? t('Se citesc documentele proiectului…', 'Loading project documents…') :
      !baseline.checkpoint ? t('Nu ai marcat încă un reper de lectură.', 'You have not marked a reading checkpoint yet.') :
        rows.length === 0 ? t('Nicio schimbare față de reperul salvat.', 'No changes since the saved checkpoint.') :
          rows.length + (rows.length === 1 ? t(' document diferit față de reper.', ' document changed since the checkpoint.') : t(' documente diferite față de reper.', ' documents changed since the checkpoint.')));

  return (
    <section data-reading-changes-panel aria-label={t("Ce s-a schimbat", "What changed")}>
      <h2>{t("Ce s-a schimbat", "What changed")}</h2>
      <p>{t("Compară manuscrisul cu ultima versiune pe care ai marcat-o ca citită. Reperul rămâne în acest profil, separat de carte.", "Compare the manuscript with the version you last marked as read. The checkpoint stays in this profile, outside the book.")}</p>
      {baseline?.checkpoint && <p>Reper: {new Date(baseline.checkpoint.markedAt).toLocaleString(en ? 'en-US' : 'ro-RO')}</p>}
      <button type="button" data-reading-changes-mark disabled={busy || dirty || !ready || !baseline || Boolean(baseline.error)} onClick={mark}>
        {t("Marchează versiunea curentă ca citită", "Mark current version as read")}
      </button>
      {dirty && <p>{t("Salvează editările deschise înainte de a marca versiunea.", "Save open edits before marking this version.")}</p>}
      <p role="status" data-reading-changes-status>{status}</p>
      {rows.map(row => (
        <article key={row.id} data-reading-changes-document={row.id}>
          <h3>{row.title || 'Document fără titlu'}</h3>
          {row.kind === 'new-document' && <p>{t("Document nou, absent din reper.", "New document, not present in the checkpoint.")}</p>}
          {row.kind === 'removed-document' && <p>{t("Document absent din proiectul curent; restaurarea unui document întreg se face separat.", "Document missing from the current project; restoring an entire document is a separate action.")}</p>}
          {row.titleChanged && <p>Titlu anterior: {row.previousTitle || 'Document fără titlu'}</p>}
          {row.ambiguous && <p>{t("Textul diferă, dar structura schimbării nu permite o restaurare sigură pe pasaje.", "The text changed, but these passages cannot be restored safely.")}</p>}
          {row.dirty && <p>{t("Restaurarea este indisponibilă cât timp documentul are modificări nesalvate.", "Save this document before restoring a passage.")}</p>}
          {row.passages.map(p => {
            const id = row.id + ':' + p.key;
            const asking = confirm?.id === id && confirm.expectedHtml === row.currentHtml;
            return (
              <section key={p.key} data-reading-changes-passage aria-label={passageName[p.kind][Number(en)]}>
                <h4>{passageName[p.kind][Number(en)]}</h4>
                <p>{t("Înainte", "Before")}</p>
                <div data-reading-changes-before style={previewStyle}>{p.beforeText || (p.beforeHtml ? 'Doar formatare sau element fără text' : 'Pasaj absent')}</div>
                <p>{t("Acum", "Now")}</p>
                <div data-reading-changes-after style={previewStyle}>{p.afterText || (p.afterHtml ? 'Doar formatare sau element fără text' : 'Pasaj absent')}</div>
                {onOpen && p.anchor
                  ? <button type="button" data-reading-changes-open onClick={() => onOpen({ id: row.id, anchor: p.anchor, expectedHtml: row.currentHtml })}>
                      {p.anchor.contextOnly ? t('Deschide contextul apropiat', 'Open nearby context') : t('Deschide pasajul', 'Open passage')}
                    </button>
                  : <p>{t("Nu există un reper unic pentru deschiderea exactă a acestui pasaj.", "There is no unique position at which to open this passage.")}</p>}
                {onRestore && <button type="button" data-reading-changes-restore disabled={busy || row.dirty} onClick={() => {
                  setConfirm({ id, expectedHtml: row.currentHtml });
                  setNotice('');
                }}>{t("Restaurează pasajul anterior", "Restore the earlier passage")}</button>}
                {asking && <div>
                  <p>{t("Se schimbă doar acest pasaj. Restul documentului și reperul salvat rămân intacte.", "Only this passage will change. The rest of the document and the checkpoint stay intact.")}</p>
                  <button type="button" data-reading-changes-confirm disabled={busy || row.dirty} onClick={() => restore(row, p)}>{t("Confirmă restaurarea", "Confirm restore")}</button>
                  <button type="button" onClick={() => setConfirm(null)}>{t("Renunță", "Cancel")}</button>
                </div>}
              </section>
            );
          })}
        </article>
      ))}
    </section>
  );
}
