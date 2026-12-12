import z from '@deepseek-ai/schemastery'
import { CommandDefinitionId } from '@deepseek-ai/dsh-commands/brand'
import { createPolicy, isServerName } from './policy.js'
import { installAutoMcp } from './auto-mcp.js'
import { installSkillSources } from './catalog.js'

export const name = 'dsh-mcp-skills'
export const inject = ['tools', 'commands', 'agents']
export const Config = z.object({
  onDemand: z.array(z.string()).default([]).volatile(),
  autoOnDemand: z.array(z.string()).default([]).volatile(),
})

export function apply(ctx, config) {
  installSkillSources(ctx)
  const automatic = () => (config.autoOnDemand?.get() ?? []).filter(isServerName)
  const configured = () => [...new Set([...config.onDemand.get(), ...automatic()].filter(isServerName))]
  const policy = createPolicy(() => ctx.tools.definitions().map(tool => tool.name), configured, () => ctx.get('mcpManager')?.list().map(s=>s.name) ?? configured())
  installAutoMcp(ctx, policy, automatic)
  ctx.effect(() => () => policy.dispose())
  ctx.on('agent/created', ({ agent }) => { policy.add(agent) })
  ctx.on('agent/disposed', ({ agent }) => { policy.remove(agent) })
  ctx.on('tools/change', () => policy.refresh())
  ctx.on('mcp-manager/status', () => policy.refresh())
  ctx.on('loader/volatile-update', () => policy.refresh())
  // On hot install an existing Agent may already have admitted a request. Do
  // not claim status for it; require a newly created/resumed Agent instead.
  const outcome = (kind, text) => ({ kind, text })
  for (const [command, enabled] of [['mcp-load', true], ['mcp-unload', false], ['mcp-status', undefined]]) {
    ctx.effect(() => ctx.commands.register({
      definitionId: CommandDefinitionId(`dsh-mcp-skills/${command}`),
      name: command,
      description: enabled === undefined ? '查看当前会话的按需 MCP' : enabled ? '加载 MCP 到当前会话' : '从当前会话卸载 MCP',
      handler({ agent, rawInput }) {
        const loaded = policy.loaded(agent)
        if (!loaded) return outcome('error', '此会话早于插件启用。请新建会话，或重启 DSH 后再试。')
        if (enabled === undefined) return outcome('success', configured().map(n => `${n}：${loaded.has(n) ? '已加载' : '未加载'}`).join('\n') || '未配置按需 MCP。')
        if (agent.status !== 'idle') return outcome('error', '当前会话正在运行，请等本轮结束后再调整。')
        const server = rawInput.trim()
        if (!isServerName(server)) return outcome('error', `用法：/${command} <服务名>`)
        if (!configured().includes(server)) return outcome('error', '该服务未标记为按需。')
        if (enabled && !ctx.tools.definitions().some(t => t.name.startsWith(`mcp__${server}__`))) {
          return outcome('error', '宿主尚未注册此服务的工具。请先检查连接。')
        }
        policy.set(agent, server, enabled)
        return outcome('success', `${server}：当前会话下一次模型请求${enabled ? '可使用' : '不再提供'}该服务工具。`)
      },
    }))
  }
}
