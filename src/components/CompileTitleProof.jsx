import React from 'react';
import { t as tr } from '../lib/i18n.js';

const label = key => tr('ui.compileProof.' + key);
export default function CompileTitleProof({ proof, onClose, onOpenNode }) {
  const jump = id => id && onOpenNode && <button type="button" onClick={() => onOpenNode(id)}>{label('jump')}</button>;
  const headings = list => list.length ? <ul>{list.map((h, i) => <li key={i}>H{h.level} · {h.text}</li>)}</ul> : '—';
  return (
    <section className="cd-panel cd-title-proof" aria-label={label('title')} style={{ overflow: 'auto', maxHeight: '40vh', padding: '.6em' }}>
      <div className="row"><strong>{label('title')}</strong><button type="button" onClick={onClose}>{tr('btn.close')}</button></div>
      <p className="small">{label('hint')}</p>
      {proof.rows.length ? <table>
        <thead><tr>{['binder', 'generated', 'source', 'body', 'status'].map(key => <th key={key} scope="col">{label(key)}</th>)}</tr></thead>
        <tbody>{proof.rows.map(row => (
          <tr key={row.section}>
            <td>{row.binder}<div>{jump(row.id)}</div></td><td style={{ whiteSpace: 'pre-line' }}>{row.title || '—'}</td>
            <td>{headings(row.sourceHeadings)}</td><td>{headings(row.bodyHeadings)}</td>
            <td>{row.flags.map(flag => <div key={flag}>{label(flag)}</div>)}</td>
          </tr>
        ))}</tbody>
      </table> : <p>{label('noSections')}</p>}
      <h3>{label('tocTitle')}</h3>
      {proof.entries.length ? <><p>{proof.tocTitle}</p><ol>{proof.entries.map((entry, i) => (
        <li key={i} style={{ marginInlineStart: (entry.level - 1) + 'em' }}>{entry.title} {jump(entry.id)}</li>
      ))}</ol></> : <p>{label('noToc')}</p>}
    </section>
  );
}
