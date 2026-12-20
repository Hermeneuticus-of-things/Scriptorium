import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { proposalEdits } from '../lib/aiTextProposal.js';

// Only decorate the document that produced the response. No manuscript transactions.
export function previewProposal(result, accepted, rejected, choose, label) {
  const editor = result?.handle?.editor;
  if (!editor || editor.isDestroyed || !result.range) return;
  const doc = editor.state.doc;
  let edits;
  try { edits = proposalEdits(editor,result.range,result.text); }
  catch { return; } // Structural edits remain in the review pane.
  const key = new PluginKey('proposalReview');
  const marks = [];
  edits.forEach(({from,to,text},i)=>{
    if (rejected.has(i)) return;
    if (to>from) marks.push(Decoration.inline(from,to,{class:'proposal-old'}));
    marks.push(Decoration.widget(to,view=>{
      const button=view.dom.ownerDocument.createElement('button');
      button.type='button';
      button.className='proposal-new';
      button.setAttribute('aria-pressed',String(!!accepted?.has(i)));
      button.title=label+' '+(i+1);
      button.setAttribute('aria-label',button.title);
      button.textContent=text || '−';
      button.addEventListener('mousedown',e=>e.preventDefault());
      button.addEventListener('click',e=>{ e.stopPropagation(); choose(i); });
      return button;
    },{side:1,stopEvent:()=>true,ignoreSelection:true}));
  });
  const decorations=DecorationSet.create(doc,marks);
  editor.registerPlugin(new Plugin({key,props:{decorations:state=>state.doc===doc?decorations:null}}));
  return ()=>{ if(!editor.isDestroyed) editor.unregisterPlugin(key); };
}
