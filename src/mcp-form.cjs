const names=/^[A-Za-z0-9_-]{1,32}$/
const refNames=/^[A-Za-z_][A-Za-z0-9_]{0,127}$/
const keyNames=/^[!#$%&'*+.^_`|~0-9A-Za-z-]{1,128}$/
const badKeys=new Set(['__proto__','constructor','prototype'])
const isRecord=v=>!!v&&typeof v==='object'&&!Array.isArray(v)
const has=(v,k)=>Object.hasOwn(v,k)
const safeField=k=>/^[A-Za-z0-9_.-]{1,50}$/.test(k)?k:'（无效字段名）'
const isServerName=name=>typeof name==='string'&&names.test(name)&&!badKeys.has(name)
const isRefName=name=>typeof name==='string'&&refNames.test(name)&&!badKeys.has(name)
const plain=v=>typeof v==='string'&&!/[\r\n\0]/.test(v)&&!v.includes('${')

function validMcpUrl(value) {
  try {
    const u=new URL(value)
    return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password
  } catch {return false}
}

// JSON.parse accepts duplicate keys. Detect them in the already valid text
// before trusting the resulting object; escaped spellings resolve to one key.
function assertUniqueKeys(text) {
  const stack=[]
  let previous
  for(const [token] of text.matchAll(/"(?:[^"\\]|\\[\s\S])*"|[{}\[\]:]/g)) {
    if(token==='{'||token==='[') stack.push(new Set())
    else if(token==='}'||token===']') stack.pop()
    else if(token===':') {
      const key=JSON.parse(previous)
      if(stack.at(-1).has(key)) throw new Error('JSON 有重复字段或服务名，请去重。')
      stack.at(-1).add(key)
    }
    previous=token
  }
}
function inputDeclarations(value) {
  if(!Array.isArray(value)||value.length>64) throw new Error('inputs 必须是简单提示输入列表。')
  for(const item of value) {
    if(!isRecord(item)||item.type!=='promptString'||!/^[A-Za-z_][\w.-]{0,127}$/.test(item.id??'')
        ||Object.keys(item).some(k=>!['id','type','description','password'].includes(k))) {
      throw new Error('只支持不含默认值的 promptString inputs；不会执行命令或读取输入值。')
    }
  }
}

function ordinary(field,key,value) {
  if(field==='env') {
    return key==='NODE_ENV'&&['development','test','production'].includes(value)
      ||key==='LOG_LEVEL'&&/^(trace|debug|info|warn|error|fatal|silent)$/i.test(value)
  }
  return ['accept','content-type'].includes(key.toLowerCase())
    &&/^(?:application\/(?:json|octet-stream)|text\/(?:plain|event-stream))(?:,\s*(?:application\/json|text\/event-stream))*$/i.test(value)
}
function inspectValues(map,field) {
  if(!isRecord(map)||Object.keys(map).length>32) throw new Error(`${field} 必须是字符串键值对象（最多 32 项）。`)
  const result=[]
  const seenHeaders=new Set()
  for(const [key,value] of Object.entries(map)) {
    if(!(field==='env'?isRefName(key):keyNames.test(key)&&!badKeys.has(key.toLowerCase()))) throw new Error(`${field} 含无效键名。`)
    if(field==='headers') {
      if(seenHeaders.has(key.toLowerCase())) throw new Error('headers 有重复字段。')
      seenHeaders.add(key.toLowerCase())
    }
    if(typeof value!=='string'||/[\r\n\0]/.test(value)) throw new Error(`${field}.${safeField(key)} 必须是单行字符串。`)
    if(ordinary(field,key,value)){result.push({key,value});continue}
    const match=value.match(/^(Bearer )?\$\{((?:credential:|env:)?[A-Za-z_][A-Za-z0-9_]{0,127}|input:[A-Za-z_][\w.-]{0,127})\}$/)
    if(!match||(match[1]&&field!=='headers')) throw new Error(`${field}.${safeField(key)} 请使用凭据占位符，不要粘贴明文。`)
    const token=match[2]
    const suggested=token.replace(/^(?:env|input|credential):/,'')
    result.push({key,prefix:match[1]??'',token,suggested:isRefName(suggested)?suggested:''})
  }
  return result
}
function row(name,input,index) {
  if(!isRecord(input)) throw new Error('服务器配置必须是对象。')
  const unknown=Object.keys(input).find(k=>!['name','type','transport','command','args','cwd','env','url','headers','enabled'].includes(k))
  if(unknown) throw new Error(`不支持字段 ${safeField(unknown)}。`)
  if(has(input,'name')&&(!isServerName(input.name)||(name&&name!==input.name))) throw new Error('服务名称无效或不一致。')
  name=name||input.name||''
  if(name&&!isServerName(name)) throw new Error('服务名应为 1–32 个英文字母、数字、下划线或短横线，且不能是保留名称。')
  if(has(input,'enabled')&&typeof input.enabled!=='boolean') throw new Error('enabled 必须是布尔值；导入总是先停用。')
  const local=has(input,'command')
  if(local===has(input,'url')) throw new Error('应只提供 command 或 url 中的一项。')
  const transport=local?'stdio':'streamable-http'
  const allowed=local?['stdio']:['http','streamable-http','streamableHttp']
  if([input.type,input.transport].some(v=>v!==undefined&&!allowed.includes(v))) throw new Error('type / transport 与字段冲突，或该传输暂不支持。')
  const entry={transport,enabled:false}
  let vars=[]
  if(local) {
    if(has(input,'headers')) throw new Error('stdio 不支持 headers；请用 env。')
    if(!plain(input.command)||!input.command.trim()) throw new Error('command 必须是非空单行字符串。')
    const args=input.args??[]
    if((has(input,'args')&&!Array.isArray(input.args))||args.some(a=>!plain(a))) throw new Error('args 必须是无占位符的单行字符串数组。')
    if(args.some(a=>/^--?(?:api[-_]?key|token|password|secret|authorization|bearer)(?:=|$)/i.test(a))) throw new Error('不要把密钥放在 args；请用 env 凭据引用。')
    if(has(input,'cwd')&&(!plain(input.cwd)||!input.cwd.trim())) throw new Error('cwd 必须是非空路径，不支持变量替换。')
    Object.assign(entry,{command:input.command.trim(),args,...(has(input,'cwd')?{cwd:input.cwd}:{})})
    if(has(input,'env')) vars=inspectValues(input.env,'env')
  } else {
    if(['args','cwd','env'].some(k=>has(input,k))) throw new Error('HTTP 不支持 args、cwd 或 env；请用 headers。')
    if(!plain(input.url)||!validMcpUrl(input.url)) throw new Error('url 必须是纯 HTTP(S) 地址，不含登录信息或占位符。')
    const u=new URL(input.url)
    if(u.hash||[...u.searchParams.keys()].some(k=>/^(?:api[_-]?key|key|token|access[_-]?token|auth|authorization|secret|password|sig|signature)$/i.test(k))) {
      throw new Error('url 不应含片段或鉴权参数；请用 headers。')
    }
    entry.url=input.url.trim()
    if(has(input,'headers')) vars=inspectValues(input.headers,'headers')
    if(vars.some(v=>v.token)&&u.protocol!=='https:'&&!['localhost','127.0.0.1','[::1]'].includes(u.hostname)) {
      throw new Error('使用凭据的远程 HTTP 必须是 HTTPS（本机回环除外）。')
    }
  }
  const refs=[...new Map(vars.filter(v=>v.token).map(v=>[v.token,{token:v.token,suggested:v.suggested}])).values()]
  return {index,name,entry,vars,refs}
}

function inspectMcpJson(text) {
  if(text.length>65536) throw new Error('JSON 过长；一次最多 65,536 字符。')
  let input
  try {input=JSON.parse(text)} catch {throw new Error('JSON 格式不正确。')}
  if(!isRecord(input)) throw new Error('请粘贴 MCP JSON 对象。')
  assertUniqueKeys(text)
  let entries
  if(has(input,'mcpServers')||has(input,'servers')) {
    if(has(input,'mcpServers')&&has(input,'servers')) throw new Error('不能同时使用 mcpServers 和 servers。')
    const container=has(input,'mcpServers')?'mcpServers':'servers'
    const unknown=Object.keys(input).find(k=> k!==container && !(k==='inputs'&&container==='servers'))
    if(unknown) throw new Error(`不支持顶层字段 ${safeField(unknown)}。`)
    if(has(input,'inputs')) inputDeclarations(input.inputs)
    const group=input[container]
    if(!isRecord(group)) throw new Error('服务器列表必须是对象。')
    entries=Object.entries(group)
  } else if(has(input,'url')||has(input,'command')) {
    entries=[['',input]]
  } else entries=Object.entries(input)
  if(entries.length===0||entries.length>32) throw new Error('一次请导入 1–32 个服务器。')
  return entries.map(([name,value],i)=>{
    try { return row(name,value,i) } catch(error) {
      return {index:i,name:isServerName(name)?name:`第 ${i+1} 项`,error:error.message}
    }
  })
}
function materializeMcp(row,bindings) {
  const entry={...row.entry}
  const values=row.vars.map(v=>{
    if(!v.token) return [v.key,v.value]
    const ref=bindings?.[v.token]
    if(!isRefName(ref)) throw new Error('请绑定已有凭据。')
    return [v.key,v.prefix+'${credential:'+ref+'}']
  })
  if(values.length) entry[entry.transport==='stdio'?'env':'headers']=Object.fromEntries(values)
  return entry
}
module.exports={inspectMcpJson,materializeMcp,isServerName,isRefName,validMcpUrl}
