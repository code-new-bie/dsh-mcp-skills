const React = require('react')
const { Button, Input, Modal, SegmentedTabs, Tag } = require('@deepseek-ai/dsh-client-ui-primitives')
const h = React.createElement
const { useEffect, useId, useState, useSyncExternalStore } = React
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

const group = (title, children) => h('label',{style:{display:'grid',gap:4}},title,children)
const button = (text, onClick, disabled=false, variant='outline') => h(Button,{onClick,disabled,variant,size:'sm'},text)
const formSnapshot = form => useSyncExternalStore(form?.subscribe.bind(form) || noop, form?.getSnapshot.bind(form) || (()=>EMPTY))
const valid = /^[A-Za-z0-9_-]{1,32}$/

function Page({ctx}) {
  const key=useId()
  const [tab,setTab]=useState('mcp')
  const [search,setSearch]=useState({mcp:'',skills:''})
  const [servers,setServers]=useState(null)
  const [sessions,setSessions]=useState(null)
  const [selected,setSelected]=useState('')
  const [catalog,setCatalog]=useState(null)
  const sessionsStore=ctx.sessions.list
  const sessionState=useSyncExternalStore(sessionsStore.subscribe,sessionsStore.getSnapshot)
  const viewed=currentSession(sessionState)
  const sessionId=sessions?.items.some(s=>s.sessionId===selected)?selected
    : sessions?.items.find(s=>s.sessionId===viewed)?.sessionId || sessions?.items[0]?.sessionId || ''
  const [edit,setEdit]=useState(null)
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  const [revision,setRevision]=useState(0)
  const skills=catalog?.sessionId===sessionId && catalog?.revision===revision ? catalog.skills : null
  const catalogFailed=catalog?.sessionId===sessionId && catalog?.revision===revision && catalog.failed
  const [mcpFailed,setMcpFailed]=useState(false)
  const manager=ctx.remote.mcpManager
  const mcpForm=ctx.configForms.get('mcp-manager')
  const policyForm=ctx.configForms.get('dsh-mcp-skills')
  const mc=formSnapshot(mcpForm)
  const policy=formSnapshot(policyForm)
  const onDemand=policy.value?.onDemand || []
  const config=mc.value?.servers || {}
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
    if(tab!=='skills') return
    const abort=new AbortController()
    setSessions(null)
    void (async()=>{try {
      const {items}=unwrap(await ctx.remote.session.list({},abort.signal))
      if(!abort.signal.aborted) setSessions({items:items.filter(s=>!s.origin && !s.parentSessionId)})
    } catch { if(!abort.signal.aborted) setSessions({failed:true,items:[]}) }})()
    return ()=>abort.abort()
  },[tab,ctx,revision])
  useEffect(()=>{
    if(tab!=='skills' || !sessionId) return
    const abort=new AbortController()
    void (async()=>{try {
      const {skills}=unwrap(await ctx.remote.skills.list({sessionId},abort.signal))
      if(!abort.signal.aborted) setCatalog({sessionId,revision,skills})
    } catch { if(!abort.signal.aborted) setCatalog({sessionId,revision,failed:true}) }})()
    return ()=>abort.abort()
  },[ctx,tab,sessionId,revision])
  const action=async(work)=>{setBusy(true);setNotice('');try{setNotice(await work())}catch{setNotice('宿主拒绝操作或连接已断开，请刷新后重试。')}finally{setBusy(false)}}
  const mutate=async(form,snapshot,ops,success)=>{
    if(snapshot.revision===undefined || !snapshot.writable) return '当前配置不可写。'
    return await form.mutate(ops,snapshot.revision) ? success : '配置未保存。请刷新后重试。'
  }
  const matches=(...values)=>values.some(v=>String(v??'').toLowerCase().includes(search[tab].trim().toLowerCase()))
  const toolbarView=h('div',{style:toolbar},h(Input,{value:search[tab],placeholder:tab==='mcp'?'搜索 MCP 服务器':'搜索技能',onChange:e=>setSearch({...search,[tab]:e.target.value})}),
    button('刷新',()=>{setNotice('');setRevision(revision+1)},busy),
    tab==='mcp' && button('添加服务器',()=>setEdit({name:'',transport:'streamable-http',value:'',args:'',original:null,revision:mc.revision}),busy||!mc.writable,'primary'))
  const rows = (servers || []).filter(s=>matches(s.name,s.status.state))
  const save=()=>action(async()=>{
    if(!valid.test(edit.name)||!edit.value.trim()) return '请填写有效的服务器名和地址或命令。'
    if(edit.transport==='streamable-http'){
      try { const u=new URL(edit.value); if(!['http:','https:'].includes(u.protocol)||u.username||u.password) return '使用不含凭据的 HTTP(S) 地址。' } catch {return '请输入有效的 HTTP(S) 地址。'}
    }
    if(edit.original===null && ((servers || []).some(s=>s.name===edit.name)||Object.hasOwn(config,edit.name))) return '该服务器已存在。'
    if(edit.original?.enabled && edit.transport==='stdio' && !window.confirm('保存会重新启动此本地 MCP 命令。确认继续？')) return '已取消保存。'
    const path=['servers',edit.name]
    const field=edit.transport==='stdio'?'command':'url'
    const ops=edit.original===null
      ? [{op:'set',path,value:{transport:edit.transport,[field]:edit.value.trim(),enabled:false,...(field==='command'?{args:edit.args.split('\n').filter(Boolean)}:{})}}]
      : [{op:'set',path:[...path,field],value:edit.value.trim()},...(field==='command'?[{op:'set',path:[...path,'args'],value:edit.args.split('\n').filter(Boolean)}]:[])]
    const draft={...mc,revision:edit.revision}
    const result=await mutate(mcpForm,draft,ops,'已保存。')
    if(result==='已保存。') setEdit(null)
    return result
  })
  const editor=edit && h(Modal,{open:true,title:edit.original===null?'添加 MCP 服务器':`编辑 ${edit.name}`,closeLabel:'关闭',
    onClose:()=>{if(!busy){setEdit(null);setNotice('')}},
    footer:h(React.Fragment,null,button('取消',()=>{setEdit(null);setNotice('')},busy),button('保存',save,busy,'primary'))},
    h('div',{style:{display:'grid',gap:12}},
      group('名称',h(Input,{value:edit.name,disabled:edit.original!==null,'data-modal-autofocus':'',onChange:e=>setEdit({...edit,name:e.target.value})})),
      group('传输方式',h('select',{style:field,value:edit.transport,disabled:edit.original!==null,onChange:e=>setEdit({...edit,transport:e.target.value,value:''})},h('option',{value:'streamable-http'},'Streamable HTTP'),h('option',{value:'stdio'},'stdio'))),
      group(edit.transport==='stdio'?'启动命令':'HTTP 地址',h(Input,{value:edit.value,onChange:e=>setEdit({...edit,value:e.target.value})})),
      edit.transport==='stdio'&&group('参数（每行一个）',h('textarea',{style:field,value:edit.args,onChange:e=>setEdit({...edit,args:e.target.value}),rows:4})),
      empty(notice || '新增服务器默认停用；凭据及高级参数由 DSH 管理。')))
  const block=h(React.Fragment,null,toolbarView,
    empty('按需服务的工具默认不会进入新会话。在会话中输入 /mcp-load <服务名> 加载，/mcp-status 查看状态。'),
    !manager || mcpFailed?empty('无法读取 MCP 服务器，请刷新重试。'):servers===null?empty('正在读取 MCP 服务器…'):!servers.length?empty('还没有配置 MCP 服务器。'):rows.length===0?empty('没有匹配的 MCP 服务器。'):null,
    ...rows.map(s=>{
      const c=Object.hasOwn(config,s.name)?config[s.name]:null
      const editable=!!c && mc.writable
      const scoped=onDemand.includes(s.name)
      return h('div',{key:s.name,style:row},
        h('div',null,h('strong',null,s.name),h('div',null,statusLabels[s.status.state]||s.status.state,
          s.status.toolCount===undefined?'':` · ${s.status.toolCount} 个工具`,c?' · '+c.transport:' · 外部来源（只读）',scoped?h(Tag,{tone:'info'},'按需'):null)),
        h('div',{style:toolbar},
          editable&&button('编辑',()=>setEdit({name:s.name,transport:c.transport,value:c.transport==='stdio'?c.command:c.url,args:(c.args||[]).join('\n'),original:c,revision:mc.revision}),busy),
          editable&&button(c.enabled?'停用':'启用',()=>{if(!c.enabled&&c.transport==='stdio'&&!window.confirm('启用会启动已保存的本地命令。确认继续？'))return
            void action(()=>mutate(mcpForm,mc,[{op:'set',path:['servers',s.name,'enabled'],value:!c.enabled}],'已保存。'))},busy),
          !!c&&button('测试连接',()=>{if(c.transport==='stdio'&&!window.confirm('测试会启动已保存的本地命令。确认继续？'))return
            void action(async()=>{const v=unwrap(await manager.probe(s.name,AbortSignal.timeout(35000)));return v.ok?(v.closeConfirmed&&!v.cleanupError?`测试通过：发现 ${v.toolNames.length}${v.truncated?'+':''} 个工具。`:'工具发现成功，但连接清理未确认。'):`测试失败：${v.stage==='connect'?'连接':'工具发现'}阶段。`})},busy),
          !!c&&button(scoped?'改为常驻':'设为按需',()=>action(()=>mutate(policyForm,policy,[{op:'set',path:['onDemand'],value:scoped?onDemand.filter(n=>n!==s.name):[...onDemand,s.name]}],'已保存。请用新会话验证。')),busy||!policy.writable)))
    }))
  const filteredSkills=(skills||[]).filter(s=>matches(s.name,s.description))
  const skillsView=h(React.Fragment,null,
    h('div',{style:toolbar},toolbarView,
      sessions?.items.length>0 && h('label',{style:{...toolbar,marginLeft:'auto'}},'会话',h('select',{style:{...field,maxWidth:'min(240px, 100%)'},value:sessionId,onChange:e=>{setNotice('');setSelected(e.target.value)}},
        ...sessions.items.map(s=>h('option',{key:s.sessionId,value:s.sessionId},`${sessionState.byId[s.sessionId]?.displayTitle || s.cwd || s.sessionId}${s.sessionId===viewed?'（当前）':''}`))))),
    empty('查看所选会话可调用的技能。在聊天框输入 /技能名 加载正文。'),
    sessions===null?empty('正在读取会话…'):sessions.failed?empty('无法读取会话，请刷新重试。'):!sessionId?empty('还没有会话。先在目标工作区新建会话，再回来查看技能。')
      :catalogFailed?empty('无法读取所选会话的技能，请切换会话或刷新重试。'):skills===null?empty('正在读取技能…')
      :!skills.length?empty('该会话没有可手动调用的技能。'):!filteredSkills.length?empty('没有匹配的技能。'):null,
    ...filteredSkills.map(s=>h('div',{key:s.name,style:row},
      h('div',{style:{minWidth:0,flex:'1 1 235px',overflowWrap:'anywhere'}},
        h('div',{style:toolbar},h('strong',null,s.name),h(Tag,{tone:s.modelInvocable?'neutral':'info'},s.modelInvocable?'模型可发现':'仅手动')),
        h('p',{style:muted},s.description)),
      !!s.path&&button('定位 SKILL.md',()=>action(async()=>{
        unwrap(await ctx.remote.session.openWorkspacePath({path:s.path,action:'reveal'}))
        return '已请求 DSH 定位文件。'
      }),busy))))
  return h('section',{style:{display:'grid',gap:12,minWidth:0,maxWidth:720}},
    h('h2',{style:title},'MCP 与 Skills'),
    h('div',{style:{width:220,maxWidth:'100%'}},h(SegmentedTabs,{size:'sm',label:'MCP 与 Skills',items:[{value:'mcp',label:'MCP',id:key+'m',panelId:key+'mp'},{value:'skills',label:'Skills',id:key+'s',panelId:key+'sp'}],value:tab,
      onChange:value=>{setNotice('');setTab(value)}})),
    notice&&!edit&&empty(notice),
    h('div',{id:key+(tab==='mcp'?'mp':'sp'),role:'tabpanel','aria-labelledby':key+(tab==='mcp'?'m':'s'),style:{display:'grid',gap:10}},tab==='mcp'?block:skillsView),editor)
}

module.exports = {
  inject:['slots','remote','configForms','sessions','remote.mcpManager','remote.session','remote.skills'],
  apply(ctx) {
    ctx.slots.inject('settings.section',()=>ctx.slots.register({
      name:'settings.section',id:'dsh-mcp-skills',order:20,label:()=> 'MCP 与 Skills',inject:()=>({ctx})
    },Page))
  }
}
