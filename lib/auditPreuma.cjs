const { audit } = require('./adaptiveAudit.cjs');
const { randomUUID } = require('node:crypto');

// The caller supplies the authorized directory, never a path from tool arguments.
function session() {
  const reports = new Map();
  return async function invoke(dir, name, args = {}, signal) {
    if (name === 'audit_profiles') return audit(null,'profiles');
    if (!dir) throw Error('Missing active project');
    if (name === 'audit_resolve') return audit(dir,'resolve',args.options,signal);
    if (name === 'audit_run') {
      const { findings, ...summary } = await audit(dir,'run',args.options,signal);
      const reportId = randomUUID();
      reports.set(dir, {reportId, findings});
      return {...summary, reportId, count:findings.length};
    }
    if (name !== 'audit_findings') throw Error('Unknown Audit Preuma tool');
    const {reportId, offset = 0} = args;
    const report = reports.get(dir);
    if (!report || report.reportId !== reportId || !Number.isSafeInteger(offset) || offset < 0)
      throw Error('Report unavailable for this project');
    return {reportId, findings:report.findings.slice(offset,offset+25), next:offset+25<report.findings.length ? offset+25 : null};
  };
}
module.exports = { session };
