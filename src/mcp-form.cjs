const serverName = /^[A-Za-z0-9_-]{1,32}$/
const record = value => !!value && typeof value === 'object' && !Array.isArray(value)

function importMcpJson(text) {
  if (text.length > 32768) throw new Error('JSON 太长，请仅粘贴一条服务配置。')
  let input
  try { input = JSON.parse(text) } catch { throw new Error('JSON 格式不正确。') }
  if (!record(input)) throw new Error('请粘贴一条 MCP 配置对象。')
  let name = ''
  if (Object.hasOwn(input, 'mcpServers') || Object.hasOwn(input, 'servers')) {
    const group = input.mcpServers ?? input.servers
    if (Object.keys(input).length !== 1 || !record(group) || Object.keys(group).length !== 1) {
      throw new Error('一次只导入一个 MCP 服务器。')
    }
    name = Object.keys(group)[0]
    input = group[name]
  } else if (!Object.hasOwn(input, 'url') && !Object.hasOwn(input, 'command') && Object.keys(input).length === 1) {
    name = Object.keys(input)[0]
    input = input[name]
  }
  if (!record(input)) throw new Error('服务器配置必须是对象。')
  if (Object.keys(input).some(key=>!['name','type','transport','command','args','url','enabled'].includes(key))) {
    throw new Error('只导入名称、地址或命令及参数。请移除请求头、环境变量、凭据等附加字段。')
  }
  if (input.name!==undefined && (typeof input.name!=='string' || (name && input.name!==name))) {
    throw new Error('服务名称不一致。')
  }
  name = name || input.name || ''
  if (name && !serverName.test(name)) throw new Error('服务名称格式不正确。')
  const local = Object.hasOwn(input,'command')
  if (local === Object.hasOwn(input,'url')) throw new Error('请只提供 command 或 url 中的一项。')
  const transport = local ? 'stdio' : 'streamable-http'
  const allowed = local ? ['stdio'] : ['http','streamable-http','streamableHttp']
  if ([input.transport,input.type].some(value=>value!==undefined && !allowed.includes(value))) {
    throw new Error('声明的传输方式与配置字段不一致，或暂不支持该方式。')
  }
  const value = local ? input.command : input.url
  if (typeof value!=='string' || !value.trim() || /[\r\n\0]/.test(value)) throw new Error('命令或地址不正确。')
  if (local) {
    if (input.args!==undefined && (!Array.isArray(input.args) || input.args.some(a=>typeof a!=='string'||/[\r\n\0]/.test(a)))) {
      throw new Error('stdio 参数必须是字符串数组，不能含换行。')
    }
  } else if (input.args!==undefined || !validMcpUrl(value)) {
    throw new Error('请输入有效且不含登录信息的 HTTP(S) 地址；HTTP 不接受 args。')
  }
  return { name, transport, value:value.trim(), args:(input.args||[]).join('\n'), importedArgs:input.args||[] }
}

function validMcpUrl(value) {
  try {
    const u = new URL(value)
    return ['http:','https:'].includes(u.protocol) && !u.username && !u.password
  } catch { return false }
}
module.exports = { importMcpJson, validMcpUrl }
