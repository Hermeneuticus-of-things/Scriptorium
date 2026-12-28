const assert=require('node:assert/strict');
const store=require('../../lib/store.cjs');
module.exports=async function testLive(page,dir,id){
  const {Client}=await import('@modelcontextprotocol/sdk/client/index.js');
  const {StdioClientTransport}=await import('@modelcontextprotocol/sdk/client/stdio.js');
  const clients=[];
  const ctl=(action,opts={})=>page.evaluate(([d,a])=>window.api.liveControl(d,a),[dir,{action,...opts}]);
  const editor=page.locator('.prose .ProseMirror').first();
  const connect=async agent=>{
    const {entry}=await ctl('copy',{agent,share:true});
    const client=new Client({name:'fixture',version:'1'});
    clients.push(client);
    await client.connect(new StdioClientTransport({...entry,stderr:'pipe'}));
    assert((await client.listTools()).tools.some(t=>t.name==='get_selection'));
    return async (name,args={},refuse=false)=>{
      const r=await client.callTool({name,arguments:args});
      if(refuse){assert(r.isError,name+' should be denied');return;}
      assert(!r.isError,name+' '+r.content[0]?.text.slice(0,120));
      return r.structuredContent;
    };
  };
  try{
    const first=await connect('codex'),second=await connect('custom-fixture');
    await ctl('test');
    await ctl('saveStyle',{style:{terms:'Scene|Original',rules:'Use short titles'}});
    assert.equal((await first('get_editorial_context')).rules,'Use short titles');
    assert.equal((await second('check_terminology')).findings[0].variant,'Original');
    const original=store.readDoc(dir,id);
    const current=await first('get_active_document');
    assert.equal(current.id,id);
    assert.equal((await first('get_document_context')).current.id,id);
    assert((await first('list_binder')).documents.some(d=>d.id===id));
    assert((await first('get_active_project')).book);
    assert((await first('read_document',{id})).text.includes('Original'));
    await first('read_document',{id,project:'other'},true);
    await first('read_document',{id:'other'},true);
    // Target the editable paragraph, not the padding of the full editor.
    // Select all through ProseMirror rather than platform-specific Home/End navigation.
    await editor.getByText('Original fixture body.',{exact:true}).click();
    await editor.press('ControlOrMeta+a');
    const selected=await editor.evaluate(root=>{
      const s=window.getSelection();
      return {focused:root===document.activeElement,inside:root.contains(s.anchorNode)&&root.contains(s.focusNode),text:s.toString().trim()};
    });
    assert.deepEqual(selected,{focused:true,inside:true,text:'Original fixture body.'});
    assert((await first('get_selection')).text.includes('Original'));
    assert((await first('get_cursor_context')).before.includes('Original'));
    for(const name of ['highlight_passage','reveal_passage'])await first(name,{id,passage:'Original'});
    const input={id,expected_sha256:current.sha256,old_fragment:'Original',new_fragment:'Reviewed'};
    const preview=async(call,data=input)=>({proposal:(await call('preview_exact_passage',data)).proposal});
    const req=await preview(first);
    const other=await preview(second);
    assert.equal((await first('apply_exact_passage',req)).status,'pending');
    assert.equal(store.readDoc(dir,id),original);
    await second('apply_exact_passage',other,true);
    await second('proposal_status',req,true);
    await ctl('pause');
    await ctl('accept',req).then(()=>assert.fail(),()=>{});
    await ctl('resume');
    await page.locator('.live-review article button').first().click();
    await editor.getByText('Reviewed fixture body.',{exact:true}).waitFor({timeout:5000});
    assert.equal((await first('proposal_status',req)).status,'visible');
    assert(store.listSnapshots(dir,id).some(s=>s.html===original));
    await second('apply_exact_passage',other,true);
    await ctl('enable',{mode:'read'});
    await first('get_selection',{},true);
    await first('preview_exact_passage',input,true);
    await ctl('enable',{mode:'edit'});
    const undo=await preview(first,{...input,expected_sha256:(await first('get_active_document')).sha256,old_fragment:'Reviewed',new_fragment:'Original'});
    assert.equal((await first('apply_exact_passage',undo)).status,'visible');
    assert.equal(store.readDoc(dir,id),original);
    await editor.getByText('Original fixture body.',{exact:true}).waitFor();
    await first('audit_resolve');
    const cancel=await preview(first);
    assert.equal((await first('cancel_proposal',cancel)).status,'cancelled');
    await first('apply_exact_passage',cancel,true);
    await ctl('enable',{mode:'propose'});
    const denied=await preview(first);
    await first('apply_exact_passage',denied);
    await page.locator('.live-review article button').last().click();
    assert.equal((await first('proposal_status',denied)).status,'rejected');
    assert.equal(store.readDoc(dir,id),original);
    if(process.env.PNEUMA_ONLY_LIVE==='1'){
      await ctl('enable',{mode:'edit'});
      const race=await preview(first);
      await editor.click();
      await page.keyboard.press('Control+End');
      await page.keyboard.type(' LOCAL');
      assert((await first('get_unsaved_status')).unsaved);
      await first('apply_exact_passage',race,true);
      assert((await editor.innerText()).includes('LOCAL'));
      assert(!store.readDoc(dir,id).includes('Reviewed'));
      console.log('PASS unsaved text blocks Live edits');
    }
    await ctl('disconnect');
    await first('get_editor_state',{},true);
    console.log('PASS Live MCP · two agents, active editor, selection, context, overlap, pause, human approval, snapshot, stale, read-only, authorized edit, audit and disconnect');
  }finally{
    await ctl('disconnect',{agent:'custom-fixture'}).catch(()=>{});
    await ctl('disconnect').catch(()=>{});
    for(const c of clients)await c.close();
  }
};
