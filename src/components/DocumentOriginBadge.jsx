import React from 'react';
import { t } from '../lib/i18n.js';
import { hasDocumentMarker } from '../lib/documentOrigin.js';
import '../document-origin.css';
export default function DocumentOriginBadge({ origin }) {
  if (!hasDocumentMarker(origin)) return null;
  const text = {
    research: t('ui.origin.research'),
    archive: t('ui.origin.archive'),
    trash: t('ui.origin.trash'),
    orientation: t('ui.origin.orientation'),
  }[origin];
  const hint = t(origin === 'orientation' ? 'ui.origin.orientationHint' : 'ui.origin.outside');
  return <span className="document-origin-badge" data-document-origin={origin} title={hint} aria-label={text + ' — ' + hint}>{text}</span>;
}
