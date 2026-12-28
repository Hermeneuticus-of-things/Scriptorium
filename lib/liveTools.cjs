const {z}=require('zod');
const id=z.string().regex(/^[A-Za-z0-9-]{1,100}$/);
const span=z.string().min(1).max(8192);
const plan={proposal:z.string().uuid()};
const target={id,passage:span};
const tools={
  editorial_list:['Read Inspector observations, replies and idea anchors',{}],
  editorial_feedback:['Append a versioned reply or observation in edit mode only',{change:require('./editorialExchange.cjs').mutation}],
  get_editorial_context:['Author-approved local book terminology and conventions',{}],
  check_terminology:['Check saved draft for variants listed by the author',{}],
  get_active_project:['Authorized open project only',{}],
  get_active_document:['Main editor document and saved revision',{}],
  get_editor_state:['Main editor view, dirty state and agent permissions',{}],
  get_rendered_revision:['Passive visible editor version acknowledgement; never flush or expose actual content',{id:id.optional(),expected_sha256:z.string().regex(/^[a-f0-9]{64}$/).optional()}],
  get_unsaved_status:['Whether pending local edits prevent changes',{}],
  get_selection:['Selected text in the main editor if shared',{}],
  get_cursor_context:['Text surrounding the main caret if shared',{radius:z.number().int().min(1).max(2000).default(300)}],
  get_document_context:['Adjacent manuscript documents',{id:id.optional()}],
  list_binder:['Manuscript titles in reading order',{}],
  read_document:['Saved manuscript text, without notes',{id}],
  reveal_passage:['Scroll to a unique passage in the active document',target],
  highlight_passage:['Temporarily highlight a unique passage',target],
  preview_exact_passage:['Check a unique literal replacement against saved sha256. Returns a short-lived proposal ID.',
    {id,expected_sha256:z.string().regex(/^[a-f0-9]{64}$/),old_fragment:span,new_fragment:span}],
  apply_exact_passage:['Submit a preview for human approval or apply in explicitly authorized mode. Check status after interruption.',plan],
  proposal_status:['Check submission, snapshot and editor confirmation',plan],
  cancel_proposal:['Withdraw your pending change and release the passage',plan],
  audit_profiles:['Audit Preuma local profiles',{}],
  audit_resolve:['Explain saved calibration for this book',{}],
  audit_run:['Local Audit Preuma on saved text',{}],
  audit_findings:['Read local report',{reportId:z.string().uuid(),offset:z.number().int().min(0).optional()}]
};
module.exports=tools;
