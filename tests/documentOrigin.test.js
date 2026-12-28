import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { documentOrigins, documentDisplayKinds } from '../src/lib/documentOrigin.js';
import Binder from '../src/components/Binder.jsx';
import DocumentOriginBadge from '../src/components/DocumentOriginBadge.jsx';
import { setLanguage } from '../src/lib/i18n.js';
const tree=[
 {id:'draft',root:'draft',title:'Manuscris',children:[{id:'active',title:'Arhivă',type:'folder',children:[{id:'active-child',title:'Text comun',type:'text',label:'Autor'}]}]},
 {id:'research',root:'research',title:'Cercetare',children:[{id:'r',type:'text',title:'Text comun',label:'Autor',includeInCompile:false},{id:'a',type:'folder',title:'Arhivă editorială · Comasări',children:[{id:'nested',type:'folder',title:'Comasări',children:[{id:'archived',type:'text',title:'Text comun',label:'Autor'}]}]}]},
 {id:'trash',root:'trash',title:'Coș',children:[{id:'deleted',title:'Text comun'}]}
];
const project={tree,labels:[{name:'Autor',color:'#1155aa'}],statuses:['Prima ciornă'],customFields:[]};
const render=(ids=null)=>renderToStaticMarkup(React.createElement(Binder,{project,docs:{},selectedId:'archived',selectedIds:new Set(['archived']),filterIds:ids,labelColorIn:{binder:true,icons:true}}));
describe('immutable tree provenance',()=>{
 it('uses the actual root, inherits arbitrarily deep, ignores title of active manuscript folder',()=>{
  const before=JSON.stringify(tree),m=documentOrigins(tree);expect([...m.entries()]).toEqual([['draft','draft'],['active','draft'],['active-child','draft'],['research','research'],['r','research'],['a','archive'],['nested','archive'],['archived','archive'],['trash','trash'],['deleted','trash']]);expect(JSON.stringify(tree)).toBe(before);
 });
 it('recalculates a moved item based on current ancestry',()=>{
  const t=structuredClone(tree);t[0].children.push(t[1].children.pop());const m=documentOrigins(t);expect(m.get('archived')).toBe('draft');
 });
 it('tree and flat collection rows show the same badge and preserve selected and author-label classes',()=>{
  const before=JSON.stringify(project);for(const html of [render(),render(['active-child','r','archived','deleted'])]){
    expect(html).toContain('data-origin="archive"');expect(html).toContain('data-origin="research"');expect(html).toContain('data-origin="trash"');expect(html).toContain('CERCETARE');expect(html).toContain('ARHIVĂ');expect(html).toContain('COȘ');expect(html).toContain('aria-selected="true"');expect(html).toContain('#1155aa');expect(html).toMatch(/data-node-id="active-child" data-origin="draft"/);
  }expect(JSON.stringify(project)).toBe(before);
 });
 it('marker has a non-color accessible label and localized English, no draft marker',()=>{
  setLanguage('en');expect(renderToStaticMarkup(React.createElement(DocumentOriginBadge,{origin:'archive'}))).toContain('ARCHIVE');expect(renderToStaticMarkup(React.createElement(DocumentOriginBadge,{origin:'draft'}))).toBe('');setLanguage('ro');
 });
});

it('marks only validated orientation branch and Roman leaves, leaving active numbering and archive identities intact',()=>{
 const t=structuredClone(tree);t[0].children.push({id:'part',title:'PARTEA V · Test',children:[{id:'orientation',title:'Intrarea în partea V · Orientare',children:[{id:'v1',title:'V.1. Exemplar'},{id:'wrong',title:'VI.1. Distinct'},{id:'numeric',title:'20.1. Exemplar'}]},{id:'chapter',title:'Capitolul 20. Test',children:[{id:'v2',title:'V.2. Not orientation'}]}]});
 const before=JSON.stringify(t),o=documentOrigins(t),k=documentDisplayKinds(t);
 expect(o.get('v1')).toBe('draft');expect(k.get('orientation')).toBe('orientation');expect(k.get('v1')).toBe('orientation');
 for(const id of ['wrong','numeric','v2','chapter'])expect(k.get(id)).toBe('draft');
 expect(k.get('archived')).toBe('archive');expect(JSON.stringify(t)).toBe(before);
 expect(renderToStaticMarkup(React.createElement(DocumentOriginBadge,{origin:'orientation'}))).toContain('INTRODUCERE PARTE');
});
