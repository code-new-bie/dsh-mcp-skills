import { parse } from 'yaml'

const start = '# dsh-mcp-skills:disabled'
const end = '# dsh-mcp-skills:end'
const original = '# dsh-mcp-skills:original '
const flags = /^(disable-model-invocation|user-invocable):[ \t]*((?:true|false|yes|no|on|off|0|1)|"(?:true|false|yes|no|on|off|0|1)"|'(?:true|false|yes|no|on|off|0|1)')[ \t]*(?:#.*)?$/i
const scopeKeys = ['disable-model-invocation','user-invocable']
const block = [start,'disable-model-invocation: true','user-invocable: false',end]
const active = data => data['disable-model-invocation'] !== true || data['user-invocable'] !== false

export function editSkillFlags(raw, enabled) {
  const match = /^(---)(\r?\n)([\s\S]*?)^---(?=\r?\n|$)/m.exec(raw)
  if (!match || match.index!==0) return null
  const nl = match[2]
  const header = match[3].slice(0,-nl.length).split(nl)
  const data = parse(match[3])
  if (!data || typeof data.name!=='string'||typeof data.description!=='string') return null
  let lines
  if (enabled) {
    const index = header.length-block.length
    if (index<0 || !block.every((line,i)=>header[index+i]===line) || active(data)) return null
    const old = header.slice(0,index)
    if (old.some(line=>line.startsWith('# dsh-mcp-skills:') && (!line.startsWith(original)||!flags.test(line.slice(original.length))))) return null
    lines = old.map(line=>line.startsWith(original)?line.slice(original.length):line)
  } else {
    if (header.some(line=>line.startsWith('# dsh-mcp-skills:'))) return null
    const matched = new Set(header.map(line=>line.match(flags)?.[1]).filter(Boolean))
    if (scopeKeys.some(key=>Object.hasOwn(data,key) && !matched.has(key))) return null
    lines = [...header.map(line=>flags.test(line)?original+line:line),...block]
  }
  // Reparse before returning to reject any malformed or ambiguous header.
  const yaml = lines.join(nl)+nl
  const result = parse(yaml)
  if (!result || result.name!==data.name || result.description!==data.description || (!enabled && active(result))) return null
  return '---'+nl+yaml+raw.slice(match[0].length-3)
}

export function isManagedDisabled(header) {
  return /(?:^|\r?\n)# dsh-mcp-skills:disabled\r?\ndisable-model-invocation: true\r?\nuser-invocable: false\r?\n# dsh-mcp-skills:end\r?\n---(?:\r?\n|$)/.test(header)
}
