import {describe,it,expect} from 'vitest';
import {settingsRows, findSettings, commandRows, normalize} from '../src/lib/settingsSearch.js';
describe('settings navigation catalog',()=>{
 it('matches MCP access independently of external AI availability, no mutation callback',()=>{
  const rows=settingsRows({project:true});
  const r=findSettings(rows,'conexiuni mcp')[0];
  expect(r.target).toBe('mcp.connection'); expect(r.scope).toBe('app');
  expect(findSettings(rows,'recitire')[0].path).toContain('Conexiuni MCP');
  expect(findSettings(rows,'permisiuni mcp')[0].target).toBe('mcp.permissions');
  expect(rows.every(x=>!x.action&&!x.run)).toBe(true);
 });
 it('supports accents and exact project branch, disambiguates scopes',()=>{
  expect(normalize('Secțiuni')).toBe('sectiuni');
  const rows=settingsRows();
  expect(findSettings(rows,'metadate proprii')[0].id).toBe('project.metadate');
  expect(findSettings(rows,'backup').some(x=>x.scope==='project')).toBe(true);
  expect(findSettings(rows,'salvare automata').some(x=>x.target==='autosaveSec')).toBe(true);
  expect(new Set(rows.map(r=>r.id)).size).toBe(rows.length);
 });
 it('without open project excludes project and session-specific MCP',()=>{
  expect(settingsRows({project:false}).some(r=>r.scope!=='app'||r.target?.startsWith('mcp.'))).toBe(false);
 });
 it('never dispatches mutating commands and keeps safe navigation',()=>{
  const cmds=commandRows({delete:{id:'delete',group:'document',label:'Șterge',run:()=>{throw Error('bad')}},history:{id:'history',group:'project',label:'Istoricul proiectului',run:()=>{throw Error('bad')}}});
  expect(cmds.find(x=>x.command==='delete').disabled).toBe(true);
  expect(cmds.find(x=>x.command==='history').disabled).toBeFalsy();
  expect(cmds.every(x=>!x.run)).toBe(true);
 });
});
