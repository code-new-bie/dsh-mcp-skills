const React = require('react')
const { Button, Input, SegmentedTabs, Tag } = require('@deepseek-ai/dsh-client-ui-primitives')
const { catalogNamespace, catalogRemote } = catalogWire
const { importMcpJson, validMcpUrl } = mcpFormCode
const h = React.createElement
const { useEffect, useId, useRef, useState, useSyncExternalStore } = React
const EMPTY = Object.freeze({ status: 'unavailable', writable: false })
const noop = () => () => {}
const statusLabels = { connected:'已连接', disabled:'已停用', connecting:'连接中', reconnecting:'重连中', failed:'连接失败', closed:'已断开', 'waiting-credentials':'等待凭据' }
const toolbar = { display:'flex', flexWrap:'wrap', gap:8, alignItems:'center' }
const row = { ...toolbar, justifyContent:'space-between', padding:'12px 14px', border:'0.5px solid var(--dsw-alias-settings-card-stroke)', background:'var(--dsw-alias-settings-card-fill)', borderRadius:'var(--dsw-radius-xl)' }
const title = { margin:0, fontSize:16, lineHeight:'24px', fontWeight:500 }
const muted = { margin:0, fontSize:13, lineHeight:'20px', color:'var(--dsw-alias-label-tertiary)' }
const field = { font:'inherit', color:'var(--dsw-alias-label-primary)', background:'var(--dsw-alias-settings-card-fill)', border:'1px solid var(--dsw-alias-settings-card-stroke)', borderRadius:8, minHeight:34, padding:'4px 8px', maxWidth:'100%' }
const empty = message => h('p',{role:'status',style:muted},message)
const unwrap = result => { if(!result?.ok) throw new Error('DSH Remote request failed'); return result.value }
const currentSession = list => Object.values(list.byId).find(s=>!s.origin && (s.retainedBy.mainView ?? 0)>0)?.id

const sourceGroups = [
  ['全局 / 内置', ['bundled']], ['用户', ['user-dsh','user-agents']],
  ['项目', ['project-dsh','project-agents']], ['自定义目录', ['custom']],
  ['运行时', ['runtime']], ['来源未标明', []],
]
const sourceLabel = source => (sourceGroups.find(([,keys])=>keys.includes(source)) || sourceGroups.at(-1))[0]
const group = (title, children) => h('label',{style:{display:'grid',gap:4}},title,children)
const button = (text, onClick, disabled=false, variant='outline') => h(Button,{onClick,disabled,variant,size:'sm'},text)
const formSnapshot = form => useSyncExternalStore(form?.subscribe.bind(form) || noop, form?.getSnapshot.bind(form) || (()=>EMPTY))
const valid = /^[A-Za-z0-9_-]{1,32}$/

function Page({ctx, readSources, toggleSkill}) {
  const key=useId()
  const [tab,setTab]=useState('mcp')
  const [search,setSearch]=useState({mcp:'',skills:''})
  const [servers,setServers]=useState(null)
  const [catalog,setCatalog]=useState(null)
  const sessionsStore=ctx.sessions.list
  const sessionState=useSyncExternalStore(sessionsStore.subscribe,sessionsStore.getSnapshot)
  const sessionId=currentSession(sessionState)
  const workspace=sessionState.projectionsBySession?.[sessionId]?.values?.workingDirectory || sessionState.byId[sessionId]?.cwd || ''
  const [edit,setEdit]=useState(null)
  const [paste,setPaste]=useState(null)
  const editorRef=useRef(null)
  useEffect(()=>{if(edit) editorRef.current?.focus()},[!!edit])
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  const [revision,setRevision]=useState(0)
  const skills=catalog?.sessionId===sessionId && catalog?.revision===revision && catalog?.workspace===workspace ? catalog.skills : null
  const catalogFailed=catalog?.sessionId===sessionId && catalog?.revision===revision && catalog?.workspace===workspace && catalog.failed
  const [mcpFailed,setMcpFailed]=useState(false)
  const manager=ctx.remote.mcpManager
  const mcpForm=ctx.configForms.get('mcp-manager')
  const policyForm=ctx.configForms.get('dsh-mcp-skills')
  const mc=formSnapshot(mcpForm)
  const policy=formSnapshot(policyForm)
  const onDemand=policy.value?.onDemand || []
  const autoOnDemand=policy.value?.autoOnDemand || []
  const config=mc.value?.servers || {}
  const mcpConfigProblem=mc.status==='loading'?'正在读取 MCP 配置，请稍后再试。'
    : mc.status!=='ready'?'当前 DSH 没有提供可编辑的 MCP 配置。请检查内置 MCP 管理组件是否启用。'
    : !mc.writable || mc.revision===undefined?'当前 DSH 配置为只读，无法添加服务器。':''
  const beginEdit=draft=>{
    setNotice(mcpConfigProblem)
    if(!mcpConfigProblem){setEdit(draft);setPaste(null)}
  }
  useEffect(()=>{
    const abort=new AbortController()
    if (tab!=='mcp' || !manager) return () => abort.abort()
    setMcpFailed(false)
    void (async()=>{try{
      for await (const current of manager.watch(abort.signal)) if(!abort.signal.aborted) setServers(current)
          if(!abort.signal.aborted) setMcpFailed(true)
    }catch{if(!abort.signal.aborted) setMcpFailed(true)}})()
    return ()=>abort.abort()
  },[manager,revision,tab])
  useEffect(()=>{
    if(tab!=='skills' || !sessionId) return
    const abort=new AbortController()
    void (async()=>{try {
      const enriched=readSources ? await readSources(sessionId,abort.signal).catch(()=>null) : null
      if(abort.signal.aborted) return
      const {skills,cwd}=enriched?.ok ? enriched.value : unwrap(await ctx.remote.skills.list({sessionId},abort.signal))
      if(!abort.signal.aborted) setCatalog({sessionId,workspace,revision,skills,cwd,hasSources:!!enriched?.ok})
    } catch { if(!abort.signal.aborted) setCatalog({sessionId,workspace,revision,failed:true}) }})()
    return ()=>abort.abort()
  },[ctx,tab,sessionId,workspace,revision,readSources])
  const action=async(work)=>{setBusy(true);setNotice('');try{setNotice(await work())}catch{setNotice('宿主拒绝操作或连接已断开，请刷新后重试。')}finally{setBusy(false)}}
  const mutate=async(form,snapshot,ops,success)=>{
    if(snapshot.revision===undefined || !snapshot.writable) return '当前配置不可写。'
    return await form.mutate(ops,snapshot.revision) ? success : '配置未保存。请刷新后重试。'
  }
  const matches=(...values)=>values.some(v=>String(v??'').toLowerCase().includes(search[tab].trim().toLowerCase()))
  const toolbarView=h('div',{style:toolbar},h(Input,{value:search[tab],placeholder:tab==='mcp'?'搜索 MCP 服务器':'搜索技能',onChange:e=>setSearch({...search,[tab]:e.target.value})}),
    button('刷新',()=>{setNotice('');setRevision(revision+1)},busy),
    tab==='mcp' && button('添加服务器',()=>beginEdit({name:'',transport:'streamable-http',value:'',args:'',original:null,revision:mc.revision}),busy,'primary'))
  const rows = (servers || []).filter(s=>matches(s.name,s.status.state))
  const importDraft=()=>{
    try {
      const draft=importMcpJson(paste)
      const name=draft.name || edit.name
      if(name && ((servers||[]).some(s=>s.name===name)||Object.hasOwn(config,name))) {
        setNotice('该服务器已存在。');return
      }
      setEdit({...edit,...draft,name});setPaste(null);setNotice('已识别 JSON，请核对后保存。新增默认停用。')
    } catch(error){setNotice(error.message)}
  }
  const save=()=>action(async()=>{
    if(!valid.test(edit.name)||!edit.value.trim()) return '请填写有效的服务器名和地址或命令。'
    if(edit.transport==='streamable-http'&&!validMcpUrl(edit.value)) return '使用不含凭据的 HTTP(S) 地址。'
    const args=edit.importedArgs ?? (edit.args===''?[]:edit.args.split(/\r?\n/))
    if(edit.original===null && ((servers || []).some(s=>s.name===edit.name)||Object.hasOwn(config,edit.name))) return '该服务器已存在。'
    if(edit.original?.enabled && edit.transport==='stdio' && !window.confirm('保存会重新启动此本地 MCP 命令。确认继续？')) return '已取消保存。'
    const path=['servers',edit.name]
    const field=edit.transport==='stdio'?'command':'url'
    const ops=edit.original===null
      ? [{op:'set',path,value:{transport:edit.transport,[field]:edit.value.trim(),enabled:false,...(field==='command'?{args}:{})}}]
      : [{op:'set',path:[...path,field],value:edit.value.trim()},...(field==='command'?[{op:'set',path:[...path,'args'],value:args}]:[])]
    const draft={...mc,revision:edit.revision}
    const result=await mutate(mcpForm,draft,ops,'已保存。')
    if(result==='已保存。') setEdit(null)
    return result
  })
  const editor=edit && h('div',{ref:editorRef,tabIndex:-1,role:'region','aria-label':edit.original===null?'添加 MCP 服务器':`编辑 ${edit.name}`,style:{...row,display:'grid',gap:12}},
    h('h3',{style:title},edit.original===null?'添加 MCP 服务器':`编辑 ${edit.name}`),
    h('div',{style:{display:'grid',gap:12}},
      group('名称',h(Input,{value:edit.name,disabled:edit.original!==null,onChange:e=>setEdit({...edit,name:e.target.value})})),
      edit.original===null && h('div',{style:{display:'grid',gap:6}},
        h('div',{style:toolbar},button(paste===null?'从 JSON 识别':'收起 JSON',()=>setPaste(paste===null?'':null),busy)),
        paste!==null && group('MCP 配置 JSON',h('textarea',{style:field,rows:4,value:paste,onChange:e=>setPaste(e.target.value)})),
        paste!==null && h('div',null,button('识别并填入',importDraft,!paste.trim()||busy))),
      h('fieldset',{style:{...toolbar,border:0,padding:0,margin:0},disabled:edit.original!==null||busy},h('legend',null,'传输方式'),
        ...[['stdio','本地 stdio'],['streamable-http','HTTP']].map(([value,label])=>h('label',{key:value},h('input',{
          type:'radio',name:key+'-transport',value,checked:edit.transport===value,
          onChange:()=>setEdit({...edit,transport:value,value:'',args:'',importedArgs:undefined})
        }),label))),
      group(edit.transport==='stdio'?'启动命令':'HTTP 地址',h(Input,{value:edit.value,onChange:e=>setEdit({...edit,value:e.target.value})})),
      edit.transport==='stdio'&&group('参数（每行一个）',h('textarea',{style:field,value:edit.args,onChange:e=>setEdit({...edit,args:e.target.value,importedArgs:undefined}),rows:4})),
      empty(notice || '新增服务器默认停用；凭据及高级参数由 DSH 管理。')),
    h('div',{style:toolbar},button('取消',()=>{setEdit(null);setPaste(null);setNotice('')},busy),button('保存',save,busy||!!mcpConfigProblem,'primary')))
  const block=h(React.Fragment,null,toolbarView,
    mcpConfigProblem && mcpConfigProblem!==notice && empty(mcpConfigProblem),editor,
    empty('按需服务默认不发送工具定义。手动按需用 /mcp-load；自动按需由模型在需要时加载到当前会话。'),
    !manager || mcpFailed?empty('无法读取 MCP 服务器，请刷新重试。'):servers===null?empty('正在读取 MCP 服务器…'):!servers.length?empty('还没有配置 MCP 服务器。'):rows.length===0?empty('没有匹配的 MCP 服务器。'):null,
    ...rows.map(s=>{
      const c=Object.hasOwn(config,s.name)?config[s.name]:null
      const editable=!!c && mc.writable
      const mode=autoOnDemand.includes(s.name)?'auto':onDemand.includes(s.name)?'manual':'always'
      return h('div',{key:s.name,style:row},
        h('div',null,h('strong',null,s.name),h('div',null,statusLabels[s.status.state]||s.status.state,
          s.status.toolCount===undefined?'':` · ${s.status.toolCount} 个工具`,c?' · '+c.transport:' · 外部来源（只读）')),
        h('div',{style:toolbar},
          editable&&button('编辑',()=>beginEdit({name:s.name,transport:c.transport,value:c.transport==='stdio'?c.command:c.url,args:(c.args||[]).join('\n'),importedArgs:c.args,original:c,revision:mc.revision}),busy),
          editable&&button(c.enabled?'停用':'启用',()=>{if(!c.enabled&&c.transport==='stdio'&&!window.confirm('启用会启动已保存的本地命令。确认继续？'))return
            void action(()=>mutate(mcpForm,mc,[{op:'set',path:['servers',s.name,'enabled'],value:!c.enabled}],'已保存。'))},busy),
          !!c&&button('测试连接',()=>{if(c.transport==='stdio'&&!window.confirm('测试会启动已保存的本地命令。确认继续？'))return
            void action(async()=>{const v=unwrap(await manager.probe(s.name,AbortSignal.timeout(35000)));return v.ok?(v.closeConfirmed&&!v.cleanupError?`测试通过：发现 ${v.toolNames.length}${v.truncated?'+':''} 个工具。`:'工具发现成功，但连接清理未确认。'):`测试失败：${v.stage==='connect'?'连接':'工具发现'}阶段。`})},busy),
          !!c&&h('label',{style:toolbar},'加载方式',h('select',{style:field,value:mode,disabled:busy||!policy.writable,
            onChange:e=>{
              const next=e.target.value
              void action(()=>mutate(policyForm,policy,[
                {op:'set',path:['onDemand'],value:[...onDemand.filter(n=>n!==s.name),...(next==='manual'?[s.name]:[])]},
                {op:'set',path:['autoOnDemand'],value:[...autoOnDemand.filter(n=>n!==s.name),...(next==='auto'?[s.name]:[])]},
              ],'已保存。请用新会话验证。'))
            }},...([['always','常驻'],['manual','手动按需'],['auto','自动按需']].map(([value,label])=>h('option',{key:value,value},label)))))))
    }))
  const filteredSkills=(skills||[]).filter(s=>matches(s.name,s.description,sourceLabel(s.source)))
  const skillRow=s=>{
    const enabled=s.modelInvocable || s.userInvocable!==false
    const mode=!enabled?'已停用':s.modelInvocable?(s.userInvocable===false?'仅模型':'模型可发现'):'仅手动'
    return h('div',{key:s.name,style:row},
      h('div',{style:{minWidth:0,flex:'1 1 235px',overflowWrap:'anywhere'}},
        h('div',{style:toolbar},h('strong',null,s.name),h(Tag,{tone:enabled?'info':'neutral'},mode),
          !s.version&&h(Tag,{tone:'quiet'},'只读')),
        h('p',{style:muted},s.description)),
      h('div',{style:toolbar},
        !!s.path&&button('定位技能文件',()=>action(async()=>{
          unwrap(await ctx.remote.session.openWorkspacePath({path:s.path,action:'reveal'}))
          return '已请求 DSH 定位文件。'
        }),busy),
        !!s.version && !!toggleSkill && button(enabled?'停用':'启用',()=>{
          if(enabled&&!window.confirm(`停用 ${s.name}？模型和 /技能名 都将无法调用；其他使用此文件的工作区也会受到影响。`)) return
          void action(async()=>{
            const {status}=unwrap(await toggleSkill(sessionId,s.name,s.version,!enabled))
            setRevision(r=>r+1)
            return ({saved:enabled?'技能已停用。':'已恢复停用前的调用方式。',stale:'技能文件已变化，列表已刷新。请核对后重试。',readonly:'当前技能不可写。',unsupported:'此技能的调用配置无法安全改写，文件未修改。'})[status]
          })
        },busy)))
  }
  const skillsView=h(React.Fragment,null,toolbarView,
    empty(sessionId?`当前工作区：${(skills&&catalog.cwd)||workspace||'正在定位…'}`:'未打开普通会话。先进入目标工作区的会话，再查看技能。'),
    sessionId && empty('停用后模型和 /技能名 都无法调用，已有消息不受影响。'),
    !sessionId?null:catalogFailed?empty('无法读取当前工作区的技能，请刷新重试。'):skills===null?empty('正在读取技能…')
      :!skills.length?empty('当前工作区没有技能。'):!filteredSkills.length?empty('没有匹配的技能。'):null,
    skills?.length>0 && !catalog.hasSources && empty('当前 DSH 未返回技能来源，列表不会猜测归类。'),
    ...sourceGroups.flatMap(([label])=>{
      const rows=filteredSkills.filter(s=>sourceLabel(s.source)===label)
      return rows.length ? [h('section',{key:label,style:{display:'grid',gap:6}},
        h('h3',{style:{...title,fontSize:14}},label),...rows.map(skillRow))] : []
    }))
  return h('section',{style:{display:'grid',gap:12,minWidth:0,maxWidth:720}},
    h('h2',{style:title},'MCP 与 Skills'),
    h('div',{style:{width:220,maxWidth:'100%'}},h(SegmentedTabs,{size:'sm',label:'MCP 与 Skills',items:[{value:'mcp',label:'MCP',id:key+'m',panelId:key+'mp'},{value:'skills',label:'Skills',id:key+'s',panelId:key+'sp'}],value:tab,
      onChange:value=>{if(!busy){setNotice('');setTab(value)}}})),
    notice&&(tab!=='mcp'||!edit)&&empty(notice),
    h('div',{id:key+(tab==='mcp'?'mp':'sp'),role:'tabpanel','aria-labelledby':key+(tab==='mcp'?'m':'s'),style:{display:'grid',gap:10}},tab==='mcp'?block:skillsView))
}

module.exports = {
  inject:['slots','remote','configForms','sessions','remote.mcpManager','remote.session','remote.skills'],
  async apply(ctx) {
    const register=(scope,readSources,toggleSkill)=>scope.slots.inject('settings.section',()=>scope.slots.register({
      name:'settings.section',id:'dsh-mcp-skills',order:20,label:()=> 'MCP 与 Skills',inject:()=>({ctx,readSources,toggleSkill})
    },Page))
    try {
      await ctx.remote.$mount(catalogRemote)
    } catch {
      register(ctx)
      return
    }
    ctx.inject(['remote.'+catalogNamespace],scope=>{
      const readSources=(id,signal)=>scope.remote[catalogNamespace].list(id,signal)
      register(scope,readSources,(id,name,version,enabled)=>scope.remote[catalogNamespace].toggle(id,name,version,enabled))
    })
  }
}
