// Only namespaces configured explicitly by the owner are candidates for deferral.
export const isServerName = name => typeof name === 'string' && /^[A-Za-z0-9_-]{1,32}$/.test(name)
const prefix = name => `mcp__${name}__`

export function exposedNames(names, configured, loaded, registered=configured) {
  const dormant = new Set(configured.filter(name=>!loaded.has(name)))
  const servers = [...new Set([...registered,...configured])].sort((a,b)=>b.length-a.length)
  const namespaces = servers.map(server=>[prefix(server),server])
  return [...new Set(names)].filter(name=>!dormant.has(namespaces.find(([p])=>name.startsWith(p))?.[1])).sort()
}

export function createPolicy(globalNames, configured, registered=configured) {
  const records = new Map()
  let reconciling = false

  function refresh() {
    if (reconciling) return // restrict/dispose synchronously emits tools/change as well.
    reconciling = true
    try {
      const names = globalNames()
      const configuredNames = configured()
      for (const [agent, record] of records) {
        for (const set of [record.loaded,record.blocked]) for (const name of set) if (!configuredNames.includes(name)) set.delete(name)
        const allowed = configuredNames.length ? exposedNames(names, configuredNames, record.loaded, registered()) : null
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
      records.set(agent, { loaded: new Set(), blocked: new Set() })
      try { refresh() } catch (error) { remove(agent); throw error }
    },
    remove,
    loaded: agent => records.get(agent)?.loaded,
    blocked: (agent,name) => records.get(agent)?.blocked.has(name) ?? false,
    set(agent, name, enabled) {
      const record=records.get(agent)
      if (!record || !configured().includes(name)) return false
      const {loaded,blocked}=record
      const previous = loaded.has(name)
      const previouslyBlocked=blocked.has(name)
      if (enabled){loaded.add(name);blocked.delete(name)} else {loaded.delete(name);blocked.add(name)}
      try { refresh() } catch (error) {
        if (previous) loaded.add(name); else loaded.delete(name)
        if (previouslyBlocked) blocked.add(name); else blocked.delete(name)
        throw error
      }
      return true
    },
    dispose() { for (const agent of [...records.keys()]) remove(agent) },
  }
}
