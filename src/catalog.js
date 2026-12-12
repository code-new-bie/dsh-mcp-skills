import { TypertRemoteService, RemoteError } from '@deepseek-ai/dsh-typert-protocol'
import { catalogNamespace, catalogRemote, catalogDescriptor } from './catalog-wire.cjs'

class SkillSources extends TypertRemoteService {
  constructor(ctx) { super(ctx, catalogNamespace) }

  async list(sessionId, signal) {
    // Access to this enrichment is owner-only, even if a remote peer is
    // independently granted another session action. Fail closed.
    if (this.ctx.invocation?.peer.principal.kind !== 'owner') {
      throw new RemoteError('remote-access/denied', 'Only the host owner can read skill sources', {action: `${catalogNamespace}/list`, reason: 'owner-only'})
    }
    signal.throwIfAborted()
    const ctx = this.ctx
    const live = ctx.agents.get(sessionId)
    const presets = ctx.get('agentPresets')
    let cwd
    let preset
    {
      using observation = await ctx.sessionQuery.observeSession(sessionId)
      if (!observation.projections) throw new Error('Skill catalog requires session projections')
      const values = observation.projections.values
      cwd = values.workingDirectory ?? observation.header.cwd ?? ctx.workingDirectory.defaultDirectory
      preset = values.agentPreset ?? undefined
    }
    const registry = (live && presets?.serviceFor(live, 'skills')) ?? ctx.get('skills')
    if (!registry) throw new Error('Skill registry unavailable')
    if (live) cwd = await ctx.workingDirectory.ensure(live, signal)
    // Native catalog behavior: unknown cold preset falls back to the root.
    await using lease = live || !presets ? undefined : await presets.acquireScope(preset).catch(() => undefined)
    const items = await registry.list({ cwd, scope: live ?? lease?.key, signal })
    return {
      skills: items.filter(skill => skill.invocation.userInvocable).map(skill => ({
        name: skill.name, description: skill.description, source: skill.source,
        modelInvocable: skill.invocation.modelInvocable,
        ...(skill.path === undefined ? {} : { path: skill.path }),
      })),
    }
  }
}

export function installSkillSources(ctx) {
  ctx.inject(['typert', 'sessionQuery', 'workingDirectory'], scope => {
    new SkillSources(scope)
    return scope.typert.register({
      package: catalogRemote.package, face: 'host', schemas: [],
      model: { services: [], events: [], objects: [] },
      invocations: [catalogDescriptor],
    })
  })
}
