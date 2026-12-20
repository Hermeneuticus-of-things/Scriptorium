import React, { useLayoutEffect, useRef, useState } from 'react';
import {uiLocale} from '../lib/i18n.js';
import { createPortal, flushSync } from 'react-dom';

// Keep a stable portal target. Moving it retains React state and event delegation.
function move(host, target) {
  const doc = host.ownerDocument;
  const active = doc.activeElement;
  const focus = host.contains(active) ? active : host.querySelector('textarea:focus');
  const sel = doc.getSelection();
  const range = sel?.rangeCount && host.contains(sel.anchorNode) && host.contains(sel.focusNode)
    ? [sel.anchorNode,sel.anchorOffset,sel.focusNode,sel.focusOffset] : null;
  const scroll = [...host.querySelectorAll('*')].filter(n => n.scrollTop || n.scrollLeft)
    .map(n => [n,n.scrollTop,n.scrollLeft]);
  const caret = focus?.tagName === 'TEXTAREA' ? [focus.selectionStart,focus.selectionEnd,focus.selectionDirection] : null;
  target.appendChild(host);
  const restore = () => {
    if (host.parentNode !== target) return;
    focus?.focus({preventScroll:true});
    if (caret) focus.setSelectionRange(...caret);
    else if (range && host.contains(range[0])) target.ownerDocument.getSelection()?.setBaseAndExtent(...range);
    for (const [node,top,left] of scroll) {node.scrollTop=top;node.scrollLeft=left;}
  };
  restore();
  window.requestAnimationFrame(()=>window.requestAnimationFrame(restore));
}

export default function PanelHost({ children, name, title, onDetached }) {
  const en = uiLocale().startsWith('en');
  const slot = useRef(null), popup = useRef(null);
  const [host] = useState(() => document.createElement('div'));
  const [away, setAway] = useState(false);
  const [expanded, expand] = useState(false);
  const [error, fail] = useState(false);
  useLayoutEffect(() => {
    const home = slot.current;
    home.appendChild(host);
    onDetached?.(false);
    return () => {
      const w = popup.current;
      popup.current = null;
      w?.close();
      host.remove();
    };
  },[host,onDetached]);
  function detach() {
    if (popup.current) { popup.current.close(); return; }
    const w = window.open('about:blank','preuma-'+name,'popup,width=820,height=720');
    if (!w) {fail(true);return;}
    fail(false);
    popup.current=w;
    w.document.title=title;
    w.document.body.dataset.panel=name;
    for (const style of document.querySelectorAll('style,link[rel=stylesheet]'))
      w.document.head.append(style.cloneNode(true));
    for (const source of [document.documentElement,document.body]) {
      const target = source===document.body?w.document.body:w.document.documentElement;
      for (const attr of source.attributes) target.setAttribute(attr.name,attr.value);
    }
    w.document.body.classList.add('panel-desktop');
    const syncAppearance = new MutationObserver(() => {
      if (w.closed) return;
      const source = document.documentElement;
      for (const attr of ['style','class','data-theme','data-ui-style']) {
        if (source.hasAttribute(attr)) w.document.documentElement.setAttribute(attr,source.getAttribute(attr));
        else w.document.documentElement.removeAttribute(attr);
      }
    });
    syncAppearance.observe(document.documentElement,{attributes:true,attributeFilter:['style','class','data-theme','data-ui-style']});
    const dock = () => {
      syncAppearance.disconnect();
      if (popup.current !== w || !slot.current) return;
      popup.current=null;
      flushSync(()=>{ setAway(false); onDetached?.(false); });
      move(host,slot.current);
      window.focus();
    };
    w.addEventListener('beforeunload',dock,{once:true});
    move(host,w.document.body);
    setAway(true);
    onDetached?.(true);
  }
  host.className='panel-host'+(expanded&&!away?' panel-expanded':'');
  return <div ref={slot} className="panel-slot" data-panel={name}>
    {createPortal(<div className="panel-inner" onKeyDownCapture={e=>{
      if(e.key==='Escape' && (expanded||away) && !e.nativeEvent.isComposing){
        e.stopPropagation(); e.preventDefault();
        if(away) popup.current?.close(); else expand(false);
      }
    }}>
      <div className="panel-controls" onMouseDown={e=>e.preventDefault()}>
        {!away && <button type="button" onClick={()=>expand(!expanded)}>{expanded?(en?'Restore':'Restrânge'):(en?'Expand':'Extinde')}</button>}
        <button type="button" onClick={detach}>{away?(en?'Dock':'Reatașează'):(en?'Undock':'Fereastră separată')}</button>
        {error && <span role="alert">Fereastra nu s-a putut deschide.</span>}
      </div>
      {children}
    </div>,host)}
  </div>;
}
