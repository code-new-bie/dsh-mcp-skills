// This tool only changes the current Agent's tool visibility. It cannot connect,
// launch, probe, supply credentials to or execute any MCP server.
export function installAutoMcp(ctx, policy, autoNames) {
  ctx.inject(['mcpManager'], scope => {
    const eligible = (agent, includeLoaded=false) => {
      const loaded = policy.loaded(agent)
      if (!loaded) return []
      const configs = new Set(autoNames())
      if (!configs.size) return []
      const servers = scope.mcpManager.list()
      const definitions = ctx.tools.definitions()
      return servers.filter(s=>configs.has(s.name) && s.configured && s.status.state==='connected'
        && !policy.blocked(agent,s.name) && (includeLoaded || !loaded.has(s.name)))
        .map(s=>({
          server:s.name,
          tools:definitions.filter(t=>{
            if (!t.name.startsWith(`mcp__${s.name}__`)) return false
            // Where namespace prefixes overlap, never describe another service's tool.
            return !servers.some(other=>other.name.length>s.name.length && t.name.startsWith(`mcp__${other.name}__`))
          }).slice(0,4).map(t=>t.name.slice(s.name.length+7)),
        })).filter(s=>s.tools.length)
    }
    const title='mcp_discover'
    scope.effect(()=>scope.tools.register({
      name:title,
      description:'Find optional MCP services only when the task likely needs an external integration not already available. Omit server to list a small set of available services, or use an exact listed server name to expose that service in the next step of this conversation. This does not run any of its tools.',
      parameters:{type:'object',properties:{server:{type:'string',description:'Exact service name to load; omit to discover available services.'}},additionalProperties:false},
      output:{schema:{type:'string'},render:(_,text)=>[{type:'text',text}]},
      async execute(args, run) {
        run.signal.throwIfAborted()
        const {agent}=run
        const candidates=eligible(agent,true)
        if(!args.server) {
          const pending=candidates.filter(s=>!policy.loaded(agent)?.has(s.server)).slice(0,12)
          return pending.length?JSON.stringify(pending):'No eligible unloaded automatic MCP services.'
        }
        if (!candidates.some(s=>s.server===args.server)) return 'That MCP is not eligible for automatic loading.'
        if (!policy.set(agent,args.server,true)) return 'The current conversation could not load that MCP.'
        return `Loaded ${args.server} for the next step of this conversation. No MCP tool was executed.`
      },
    },{when:({agent})=>eligible(agent).length>0}))
  })
}
