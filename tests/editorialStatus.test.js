import {describe,it,expect} from 'vitest';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import crypto from 'node:crypto';
import {createRequire} from 'node:module';const require=createRequire(import.meta.url);
const {readEditorialStatus,parseSeal}=require('../lib/editorialStatus.cjs');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
describe('EC passive native status',()=>{
 it('exact saved hash vs sealed, no body return, pending on changed native, protected C0/archive',()=>{
  const d=fs.mkdtempSync(path.join(os.tmpdir(),'ec-banner-test-'));try{
  const old='<p>original</p>',changed='<p>nou</p>',run='f0000000-0000-0000-0000-000000000000';
  const p={customFields:[{title:'EC · Versiune sigilată'}],tree:[{root:'draft',children:[{id:'c0',type:'text'},{label:'Parte',children:[{id:'a',type:'text',custom:{'EC · Versiune sigilată':run+' | '+sha(old),'EC · Stare editorială':'OBLIGATIE_DESCHISA: 2','EC · Dovezi circuite':'GLOSAR_METAFIZIC · DE_VERIFICAT_SURSA · SURSĂ DESCHISĂ · receipt'}}]}]},{root:'research',children:[{id:'archive',type:'text'}]}]};
  fs.mkdirSync(path.join(d,'docs'));fs.writeFileSync(path.join(d,'project.json'),JSON.stringify(p));fs.writeFileSync(path.join(d,'docs','a.html'),old);
  const a=readEditorialStatus(d,'a');expect(a.status).toBe('SEALED_MATCH');expect(a.savedSha).toBe(sha(old));expect(a.seal.sourceOpen).toBe(1);expect(a.seal.counts.OBLIGATIE_DESCHISA).toBe(2);expect(JSON.stringify(a)).not.toContain(old);
  fs.writeFileSync(path.join(d,'docs','a.html'),changed);expect(readEditorialStatus(d,'a').status).toBe('SAVED_AUDIT_PENDING');expect(readEditorialStatus(d,'archive').eligible).toBe(false);expect(readEditorialStatus(d,'c0').eligible).toBe(false);expect(()=>readEditorialStatus(d,'../a')).toThrow('INVALID_DOCUMENT_ID');expect(fs.readFileSync(path.join(d,'project.json'),'utf8')).toBe(JSON.stringify(p));
  }finally{const resolved=path.resolve(d),allowed=path.resolve(os.tmpdir());if(path.dirname(resolved)===allowed&&path.basename(resolved).startsWith('ec-banner-test-'))fs.rmSync(resolved,{recursive:true,force:true});}
 });
 it('rejects corrupt seal',()=>expect(parseSeal({'EC · Versiune sigilată':'x | bogus'})).toBeNull());
});