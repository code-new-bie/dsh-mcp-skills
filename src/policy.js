// Only namespaces configured explicitly by the owner are candidates for deferral.
export const isServerName = name => typeof name === 'string' && /^[A-Za-z0-9_-]{1,32}$/.test(name)
const prefix = name => `mcp__${name}__`

export function exposedNames(names, configured, loaded) {
  const dormant = configured.filter(name => !loaded.has(name)).map(prefix)
  return [...new Set(names)].filter(name => !dormant.some(p => name.startsWith(p))).sort()
}

export function createPolicy(globalNames, configured) {
  const records = new Map()
  let reconciling = false

  function refresh() {
    if (reconciling) return // restrict/dispose synchronously emits tools/change as well.
    reconciling = true
    try {
      const names = globalNames()
      const configuredNames = configured()
      for (const [agent, record] of records) {
        for (const name of record.loaded) if (!configuredNames.includes(name)) record.loaded.delete(name)
        const allowed = configuredNames.length ? exposedNames(names, configuredNames, record.loaded) : null
        const key = JSON.stringify(allowed)
        if (key === record.key) continue
        // Install the new intersecting mask before retiring the old one.
        const off = allowed === null ? undefined : agent.ctx.tools.restrict({ allow: allowed })
        const previous = record.off
        record.key = key
        record.off = off
        previous?.()
      }
    } finally {
      reconciling = false
    }
  }

  function remove(agent) {
    const record = records.get(agent)
    records.delete(agent)
    record?.off?.()
  }

  return {
    refresh,
    add(agent) {
      if (records.has(agent)) return
      records.set(agent, { loaded: new Set() })
      try { refresh() } catch (error) { remove(agent); throw error }
    },
    remove,
    loaded: agent => records.get(agent)?.loaded,
    set(agent, name, enabled) {
      const loaded = records.get(agent)?.loaded
      if (!loaded || !configured().includes(name)) return false
      const previous = loaded.has(name)
      if (enabled) loaded.add(name); else loaded.delete(name)
      try { refresh() } catch (error) {
        if (previous) loaded.add(name); else loaded.delete(name)
        throw error
      }
      return true
    },
    dispose() { for (const agent of [...records.keys()]) remove(agent) },
  }
}
