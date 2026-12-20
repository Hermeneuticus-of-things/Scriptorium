import React from 'react';
import {t} from '../lib/i18n.js';
import LiveSettings from './LiveSettings.jsx';
export default function McpConnectDialog({ api, dir, onClose, english }) {
  return <div className="modal-backdrop" onClick={onClose}>
    <div className="modal wide" role="dialog" aria-label={t('ui.mcp.titlu')} onClick={e=>e.stopPropagation()}>
      <LiveSettings api={api} dir={dir} english={english}/>
      <div className="actions"><button type="button" onClick={onClose}>{t('btn.close')}</button></div>
    </div>
  </div>;
}
