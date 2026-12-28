// Use an already connected Live MCP client. Never create credentials or write project files.
export function editorialCore(client) {
  async function call(name, args = {}) {
    const result = await client.callTool({ name, arguments: args });
    if (result.isError) throw Error(result.content?.[0]?.text || 'EDITORIAL_REQUEST_FAILED');
    return result.structuredContent;
  }
  async function list() {
    const result = await call('editorial_list');
    if (!Array.isArray(result?.items)) throw Error('INVALID_FEEDBACK_LIST');
    return result.items;
  }
  function prepare(row, { op, author, text, signal }) {
    if (row.state === 'STALE' || row.refs.some(r => r.stale)) throw Error('STALE_ANCHOR');
    return {
      op, id: row.id, expected: row.version, scope: row.scope, author, text, signal,
      reference: row.reference,
      refs: row.refs.map(({ doc, paragraph, digest }) => ({ doc, paragraph, digest })),
    };
  }
  async function submit(change) {
    const receipt = await call('editorial_feedback', { change });
    if (receipt?.id !== change.id || receipt.op !== change.op || receipt.version !== change.expected + 1)
      throw Error('INVALID_FEEDBACK_RECEIPT');
    const current = (await list()).find(r => r.id === change.id);
    if (!current || current.version < receipt.version ||
        (current.version === receipt.version && current.op !== receipt.op)) throw Error('READBACK_FAILED');
    return { receipt, current, superseded: current.version > receipt.version };
  }
  return { list, prepare, submit };
}
