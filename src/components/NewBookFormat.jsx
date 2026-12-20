import React from 'react';
import {uiLocale} from '../lib/i18n.js';

export default function NewBookFormat({value,onChange}) {
  const en=uiLocale().startsWith('en');
  const select=(key,label,choices)=><label>{label}
    <select value={value[key]??''} data-book-format={key} onChange={e=>{
      const next={...value};
      if (!e.target.value) delete next[key];
      else next[key]=key==='size'?Number(e.target.value):e.target.value;
      onChange(next);
    }}>
      <option value="">{en?'Inherit':'Implicit'}</option>
      {choices.map(([v,l])=><option key={v} value={v}>{l}</option>)}
    </select>
  </label>;
  return <details className="new-book-format">
    <summary>{en?'Writing format':'Formatarea textului'}</summary>
    <div className="row">
      {select('align',en?'Alignment':'Aliniere',[['left',en?'Left':'Stânga'],['justify',en?'Justified':'Justificat'],['center',en?'Centre':'Centrat'],['right',en?'Right':'Dreapta']])}
      {select('font','Font',['Georgia','Arial','Times New Roman','Segoe UI','Garamond'].map(f=>[f,f]))}
      {select('size',en?'Size':'Mărime',[12,14,16,18,20,22,24,28,32].map(n=>[n,n+' px']))}
      {select('weight',en?'Weight':'Grosime',[['normal','Normal'],['bold',en?'Bold':'Aldin']])}
    </div>
    <p style={{fontFamily:value.font,fontSize:value.size,fontWeight:value.weight,textAlign:value.align}}>
      {en?'The first page of my book.':'Prima pagină din cartea mea.'}
    </p>
  </details>;
}
