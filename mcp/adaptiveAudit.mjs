import engine from '../lib/auditPreuma.cjs';

export function registerAudit(tool, z) {
  const invoke = engine.session();
  const project = z.string().min(1).describe('Absolute path explicitly authorized with --project');
  const options = z.object({
    genre: z.enum(['fiction','expository','general']).optional(),
    language: z.enum(['ro','en','und']).optional(),
    sentenceWords: z.number().int().min(5).max(200).optional()
  }).strict().optional();
  const scoped = { strictScope: true, structured: true };
  tool('audit_profiles','Audit Preuma · Local profiles and sentence thresholds', {}, () => invoke(null,'audit_profiles'), { global:true, structured:true });
  tool('audit_resolve','Audit Preuma · Explain calibration for saved draft', {project, options},
    (dir, a) => invoke(dir,'audit_resolve',a), scoped);
  tool('audit_run','Audit Preuma · Review saved draft locally. Returns a session report ID.', {project, options}, (dir,a) => invoke(dir,'audit_run',a), scoped);
  tool('audit_findings','Audit Preuma · Read latest session report for the same project', {
    project, reportId:z.string().uuid(), offset:z.number().int().nonnegative().default(0)
  }, (dir,a) => invoke(dir,'audit_findings',a), scoped);
}
