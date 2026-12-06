'use strict';

/**
 * Registru mic și determinist pentru motoarele locale și remote.
 * Registry-ul nu pornește procese și nu citește credentiale; resolverele primesc contextul explicit.
 */
function createEngineRegistry(definitions = []) {
  const engines = new Map();
  for (const definition of definitions) register(definition);

  function register(definition) {
    if (!definition || !definition.id) throw new Error('Un engine trebuie să aibă un id.');
    if (typeof definition.resolve !== 'function') throw new Error(`Engine-ul ${definition.id} nu are resolver.`);
    engines.set(String(definition.id), Object.freeze({
      kind: 'remote-api',
      capabilities: [],
      ...definition,
      id: String(definition.id),
      capabilities: Object.freeze([...(definition.capabilities || [])]),
    }));
    return engines.get(String(definition.id));
  }

  function get(id) {
    return engines.get(String(id)) || null;
  }

  function list() {
    return [...engines.values()].map(({ resolve, inspect, ...publicDefinition }) => ({ ...publicDefinition, capabilities: [...publicDefinition.capabilities] }));
  }

  function resolve(id, context = {}) {
    const engine = get(id);
    if (!engine) throw new Error(`Engine necunoscut: ${id}`);
    return engine.resolve(context);
  }

  async function inspect(id, context = {}) {
    const engine = get(id);
    if (!engine) throw new Error(`Engine necunoscut: ${id}`);
    const descriptor = await engine.resolve(context);
    const extra = typeof engine.inspect === 'function' ? await engine.inspect({ ...context, descriptor }) : {};
    return {
      id: engine.id,
      kind: engine.kind,
      capabilities: [...engine.capabilities],
      descriptor,
      ...extra,
    };
  }

  return { register, get, list, resolve, inspect };
}

module.exports = { createEngineRegistry };
