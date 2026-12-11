const React = require('react')
const { Button, Input, SegmentedTabs } = require('@deepseek-ai/dsh-client-ui-primitives')
const h = React.createElement
const { useEffect, useId, useState, useSyncExternalStore } = React
const EMPTY = Object.freeze({ status: 'unavailable', writable: false })
const noop = () => () => {}
const statusLabels = { connected:'已连接', disabled:'已停用', connecting:'连接中', reconnecting:'重连中', failed:'连接失败', closed:'已断开', 'waiting-credentials':'等待凭据' }
const toolbar = { display:'flex', flexWrap:'wrap', gap:8, alignItems:'center' }
const row = { ...toolbar, justifyContent:'space-between', padding:'10px 0', borderBottom:'1px solid var(--dsw-alias-border-default, #8884)' }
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
  const [skills,setSkills]=useState(null)
  const [edit,setEdit]=useState(null)
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  const [revision,setRevision]=useState(0)
  const manager=ctx.remote.mcpManager
  const mcpForm=ctx.configForms.get('mcp-manager')
  const policyForm=ctx.configForms.get('dsh-mcp-skills')
  const mc=formSnapshot(mcpForm)
  const policy=formSnapshot(policyForm)
  const onDemand=policy.value?.onDemand || []
  const config=mc.value?.servers || {}
  useEffect(()=>{
    const abort=new AbortController()
    setServers(null)
    if (!manager) return () => abort.abort()
    void (async()=>{try{
      for await (const current of manager.watch(abort.signal)) if(!abort.signal.aborted) setServers(current)
    }catch{if(!abort.signal.aborted) setNotice('无法读取宿主 MCP 状态。')}})()
    return ()=>abort.abort()
  },[manager,revision])
  useEffect(()=>{
    let live=true
    if(tab==='skills') void ctx.remote.session.list({}).then(data=>{
      if(live){setSessions(data.items);setSelected(old=>data.items.some(s=>s.sessionId===old)?old:'')}
    }).catch(()=>{if(live) setNotice('无法读取会话列表。')})
    return ()=>{live=false}
  },[tab,ctx,revision])
  useEffect(()=>{
    let live=true
    setSkills(null)
    if(tab==='skills' && selected) void ctx.remote.skills.list({sessionId:selected}).then(data=>{
      if(live) setSkills(data.skills)
    }).catch(()=>{if(live) setNotice('无法读取该会话的技能目录。')})
    return ()=>{live=false}
  },[ctx,tab,selected,revision])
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
  const block=edit ? h('div',{style:{display:'grid',gap:12,maxWidth:560}},
    h('strong',null,edit.original===null?'添加 MCP 服务器':`编辑 ${edit.name}`),
    group('名称',h(Input,{value:edit.name,disabled:edit.original!==null,onChange:e=>setEdit({...edit,name:e.target.value})})),
    group('传输方式',h('select',{value:edit.transport,disabled:edit.original!==null,onChange:e=>setEdit({...edit,transport:e.target.value,value:''})},h('option',{value:'streamable-http'},'Streamable HTTP'),h('option',{value:'stdio'},'stdio'))),
    group(edit.transport==='stdio'?'启动命令':'HTTP 地址',h(Input,{value:edit.value,onChange:e=>setEdit({...edit,value:e.target.value})})),
    edit.transport==='stdio'&&group('参数（每行一个）',h('textarea',{value:edit.args,onChange:e=>setEdit({...edit,args:e.target.value}),rows:4})),
    h('small',null,'新增服务默认停用；凭据及高级参数继续由宿主管理。'),
    h('div',{style:toolbar},button('取消',()=>setEdit(null),busy),button('保存',save,busy,'primary')))
  : h(React.Fragment,null,toolbarView,
    h('p',null,'按需服务在新会话默认隐藏。使用 /mcp-load <服务名> 加载到当前会话；/mcp-status 查看状态。'),
    !manager?h('p',null,'宿主没有提供 MCP Remote。'):servers===null?h('p',{role:'status'},'正在读取 MCP 状态…'):rows.length===0?h('p',null,'没有匹配的 MCP 服务。'):null,
    ...rows.map(s=>{
      const c=Object.hasOwn(config,s.name)?config[s.name]:null
      const editable=!!c && mc.writable
      const scoped=onDemand.includes(s.name)
      return h('div',{key:s.name,style:row},
        h('div',null,h('strong',null,s.name),h('div',null,statusLabels[s.status.state]||s.status.state,
          s.status.toolCount===undefined?'':` · ${s.status.toolCount} 个工具`,c?' · '+c.transport:' · 外部来源（只读）',scoped?' · 按需':'')),
        h('div',{style:toolbar},
          editable&&button('编辑',()=>setEdit({name:s.name,transport:c.transport,value:c.transport==='stdio'?c.command:c.url,args:(c.args||[]).join('\n'),original:c,revision:mc.revision}),busy),
          editable&&button(c.enabled?'停用':'启用',()=>{if(!c.enabled&&c.transport==='stdio'&&!window.confirm('启用会启动已保存的本地命令。确认继续？'))return
            void action(()=>mutate(mcpForm,mc,[{op:'set',path:['servers',s.name,'enabled'],value:!c.enabled}],'已保存。'))},busy),
          !!c&&button('测试连接',()=>{if(c.transport==='stdio'&&!window.confirm('测试会启动已保存的本地命令。确认继续？'))return
            void action(async()=>{const v=await manager.probe(s.name,AbortSignal.timeout(35000));return v.ok?(v.closeConfirmed&&!v.cleanupError?`测试通过：发现 ${v.toolNames.length}${v.truncated?'+':''} 个工具。`:'工具发现成功，但连接清理未确认。'):`测试失败：${v.stage==='connect'?'连接':'工具发现'}阶段。`})},busy),
          !!c&&button(scoped?'改为常驻':'设为按需',()=>action(()=>mutate(policyForm,policy,[{op:'set',path:['onDemand'],value:scoped?onDemand.filter(n=>n!==s.name):[...onDemand,s.name]}],'已保存。请用新会话验证。')),busy||!policy.writable)))
    }))
  const skillsView=h(React.Fragment,null,toolbarView,
    h('label',null,'工作区会话 ',h('select',{value:selected,onChange:e=>setSelected(e.target.value)},h('option',{value:''},'选择一条会话'),
      ...(sessions||[]).map(s=>h('option',{key:s.sessionId,value:s.sessionId},`${s.projections?.title || s.cwd || '会话'} · ${s.sessionId.slice(-9)}`)))),
    h('p',null,'目录来自所选会话。使用 DSH 输入框的 /技能名 手动加载。'),
    selected && skills===null?h('p',{role:'status'},'正在读取技能…'):null,
    skills?.length===0?h('p',null,'该会话没有可手动调用的技能。'):null,
    ...(skills||[]).filter(s=>matches(s.name,s.description)).map(s=>h('div',{key:s.name,style:row},
      h('div',{style:{minWidth:0,flex:'1 1 240px'}},h('strong',null,s.name),h('div',null,s.description),h('small',null,s.modelInvocable?'模型可发现':'仅手动')),
      !!s.path&&button('定位 SKILL.md',()=>action(async()=>{await ctx.remote.session.openWorkspacePath({path:s.path,action:'reveal'});return '已请求宿主定位文件。'}),busy))))
  return h('section',{style:{display:'grid',gap:12,minWidth:0,padding:'12px 2px'}},
    h(SegmentedTabs,{label:'MCP 与 Skills',items:[{value:'mcp',label:'MCP',id:key+'m',panelId:key+'mp'},{value:'skills',label:'Skills',id:key+'s',panelId:key+'sp'}],value:tab,
      onChange:value=>{if(edit&&!window.confirm('放弃未保存的编辑？'))return;setEdit(null);setNotice('');setTab(value)}}),
    notice&&h('div',{role:'status'},notice),
    h('div',{id:key+(tab==='mcp'?'mp':'sp'),role:'tabpanel','aria-labelledby':key+(tab==='mcp'?'m':'s'),style:{display:'grid',gap:10}},tab==='mcp'?block:skillsView))
}

module.exports = {
  inject:['slots','remote','configForms','remote.mcpManager','remote.session','remote.skills'],
  apply(ctx) {
    ctx.slots.inject('plugins.tab',()=>ctx.slots.register({
      name:'plugins.tab',id:'dsh-mcp-skills',label:()=> 'MCP 与 Skills',inject:()=>({ctx})
    },Page))
  }
}
