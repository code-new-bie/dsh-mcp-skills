const React = require('react')
const { Button, Input, SegmentedTabs, Switch, Tag } = require('@deepseek-ai/dsh-client-ui-primitives')
const { catalogNamespace, catalogRemote } = catalogWire
const { inspectMcpJson, materializeMcp, isServerName, isRefName, validMcpUrl } = mcpFormCode
const { loadSkillsOverview, skillGroups } = skillOverviewCode
const h = React.createElement
const { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } = React
const EMPTY = Object.freeze({ status: 'unavailable', writable: false })
const noop = () => () => {}
const statusLabels = { connected:'已连接', disabled:'已停用', connecting:'连接中', reconnecting:'重连中', failed:'连接失败', closed:'已断开', 'waiting-credentials':'等待凭据' }
const toolbar = { display:'flex', flexWrap:'wrap', gap:8, alignItems:'center' }
const surface = { border:'1px solid var(--dsw-alias-settings-card-stroke)', background:'var(--dsw-alias-settings-card-fill)', borderRadius:'var(--dsw-radius-xl)' }
const row = { ...toolbar, justifyContent:'space-between', padding:'10px 14px' }
const listBox = children => h('ul',{style:{...surface,listStyle:'none',margin:0,padding:0}},...children)
const rowItem = (name,index,...children) => h('li',{key:name,style:{...row,...(index?{borderTop:'1px solid var(--dsw-alias-settings-card-stroke)'}:{})}},...children)
const stack = {display:'grid',gap:12,minWidth:0}
const grow = {minWidth:0,flex:'1 1 190px',overflowWrap:'anywhere'}
const loadingLabels = {always:'常驻',manual:'手动按需',auto:'自动按需'}
const title = { margin:0, fontSize:16, lineHeight:'24px', fontWeight:500 }
const muted = { margin:0, fontSize:13, lineHeight:'20px', color:'var(--dsw-alias-label-tertiary)' }
const field = { font:'inherit', color:'var(--dsw-alias-label-primary)', background:'var(--dsw-alias-settings-card-fill)', border:'1px solid var(--dsw-alias-settings-card-stroke)', borderRadius:8, minHeight:34, padding:'4px 8px', maxWidth:'100%' }
const empty = message => h('p',{role:'status',style:muted},message)
const unwrap = result => { if(!result?.ok) throw new Error('DSH Remote request failed'); return result.value }
const group = (title, children) => h('label',{style:{display:'grid',gap:4}},title,children)
const button = (text, onClick, disabled=false, variant='outline') => h(Button,{onClick,disabled,variant,size:'sm'},text)
const formSnapshot = form => useSyncExternalStore(form?.subscribe.bind(form) || noop, form?.getSnapshot.bind(form) || (()=>EMPTY))

function Page({ctx, readSources, toggleSkill}) {
  const key=useId()
  const [tab,setTab]=useState('mcp')
  const [search,setSearch]=useState({mcp:'',skills:''})
  const [servers,setServers]=useState(null)
  const [catalog,setCatalog]=useState(null)
  const workspaceStore=ctx.workspaces.list
  const workspaceSource=useMemo(()=>({subscribe:workspaceStore.subscribe.bind(workspaceStore),getSnapshot:workspaceStore.getSnapshot.bind(workspaceStore)}),[workspaceStore])
  const workspaceState=useSyncExternalStore(workspaceSource.subscribe,workspaceSource.getSnapshot)
  const workspaces=workspaceState.items
  const [category,setCategory]=useState(null)
  const [mcpDetail,setMcpDetail]=useState(null)
  const [skillDetail,setSkillDetail]=useState(null)
  const [edit,setEdit]=useState(null)
  const [originalEdit,setOriginalEdit]=useState(null)
  const [addMode,setAddMode]=useState('manual')
  const [paste,setPaste]=useState('')
  const [importRows,setImportRows]=useState(null)
  const [importRevision,setImportRevision]=useState(undefined)
  const headingRef=useRef(null)
  const focusedView=tab==='mcp'?(edit?'editor':mcpDetail??'list'):skillDetail?.key??'list'
  const viewRef=useRef(null)
  useEffect(()=>{
    if(viewRef.current?.tab===tab && viewRef.current.view!==focusedView) headingRef.current?.focus()
    viewRef.current={tab,view:focusedView}
  },[focusedView,tab])
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  const [revision,setRevision]=useState(0)
  const currentCatalog=catalog?.workspaces===workspaces && catalog.revision===revision ? catalog : null
  const groups=useMemo(()=>currentCatalog?skillGroups(workspaces,currentCatalog.results):[],[workspaces,currentCatalog])
  const skills=groups.flatMap(g=>g.skills)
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
    if(!mcpConfigProblem){setEdit(draft);setOriginalEdit(draft);setAddMode('manual');setPaste('');setImportRows(null)}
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
    if(tab!=='skills'||!readSources) return
    const abort=new AbortController()
    void loadSkillsOverview(workspaces,async(id,signal)=>unwrap(await readSources(id,signal)),abort.signal,
      snapshot=>setCatalog({workspaces,revision,...snapshot}))
    return ()=>abort.abort()
  },[tab,workspaces,revision,readSources])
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
  const collides=name=>!!name&&((servers||[]).some(s=>s.name===name)||Object.hasOwn(config,name))
  const changeRow=(index,apply)=>setImportRows(rows=>rows?.map(r=>r.index===index?apply(r):r))
  const inspect=()=>{
    try {
      setImportRows(inspectMcpJson(paste).map(r=>({...r,selected:!r.error&&!collides(r.name), needsName:!r.error&&!r.name,
        bindings:Object.fromEntries((r.refs||[]).map(ref=>[ref.token,{name:ref.suggested,checked:false}]))})))
      setImportRevision(mc.revision)
      setNotice('请核对后导入。新增服务器一律停用。')
    } catch(error){setImportRows(null);setNotice(error.message)}
  }
  const importProblem=r=>r.error || (r.name&&(collides(r.name)||importRows.filter(other=>!other.error&&other.name===r.name).length>1)
    ? '名称已存在或在本批中重复。' : r.name&&!isServerName(r.name)?'服务名称格式不正确。':'')
  const readyRow=r=>isServerName(r.name)&&!importProblem(r)&&r.refs.every(ref=>r.bindings[ref.token]?.checked)
  const selectedImports=(importRows??[]).filter(r=>r.selected)
  const verifyCredential=(row,token)=>action(async()=>{
    const name=row.bindings[token].name.trim()
    if(!isRefName(name)) return '请输入有效的 DSH 凭据名称。'
    const result=await ctx.remote.credentials?.describe([name])
    const checked=!!(result?.ok&&Object.hasOwn(result.value,name)&&result.value[name]?.configured)
    changeRow(row.index,r=>({...r,bindings:{...r.bindings,[token]:{name,checked}}}))
    return checked?'凭据引用已验证。':'未找到该凭据或当前连接无法验证。请在 DSH 中保存后重试。'
  })
  const saveImport=()=>action(async()=>{
    if(!selectedImports.length||selectedImports.some(r=>!readyRow(r))) return '请先完成所选项的校验。'
    if(importRevision!==mc.revision) return 'MCP 配置已变化。请重新预览，再选择要导入的服务器。'
    const ops=selectedImports.map(r=>({op:'set',path:['servers',r.name],
      value:materializeMcp(r,Object.fromEntries(r.refs.map(ref=>[ref.token,r.bindings[ref.token].name])))}))
    const success=`已导入 ${ops.length} 个服务器，均为停用。可在详情中测试连接。`
    const result=await mutate(mcpForm,{...mc,revision:importRevision},ops,success)
    if(result===success){setEdit(null);setOriginalEdit(null);setPaste('');setImportRows(null);setMcpDetail(null)}
    return result
  })
  const save=()=>action(async()=>{
    if(!isServerName(edit.name)||!edit.value.trim()) return '请填写有效的服务器名和地址或命令。'
    if(edit.transport==='streamable-http'&&!validMcpUrl(edit.value)) return '使用不含凭据的 HTTP(S) 地址。'
    const args=edit.importedArgs ?? (edit.args===''?[]:edit.args.split(/\r?\n/))
    if(edit.original===null && ((servers || []).some(s=>s.name===edit.name)||Object.hasOwn(config,edit.name))) return '该服务器已存在。'
    if(edit.original && edit.original.enabled!==false && edit.transport==='stdio' && !window.confirm('保存会重新启动此本地 MCP 命令。确认继续？')) return '已取消保存。'
    const path=['servers',edit.name]
    const field=edit.transport==='stdio'?'command':'url'
    const ops=edit.original===null
      ? [{op:'set',path,value:{transport:edit.transport,[field]:edit.value.trim(),enabled:false,...(field==='command'?{args}:{})}}]
      : [{op:'set',path:[...path,field],value:edit.value.trim()},...(field==='command'?[{op:'set',path:[...path,'args'],value:args}]:[])]
    const draft={...mc,revision:edit.revision}
    const result=await mutate(mcpForm,draft,ops,'已保存。')
    if(result==='已保存。') {setEdit(null);setOriginalEdit(null);setPaste('');setImportRows(null);setMcpDetail(null)}
    return result
  })
  const viewTitle=text=>h('h3',{style:title,tabIndex:-1,ref:headingRef},text)
  const back=(label,onClick)=>button(label,onClick,busy,'ghost')
  const closeEditor=()=>{
    if((edit!==originalEdit||paste.trim())&&!window.confirm('放弃未保存的 MCP 配置？')) return
    setEdit(null);setOriginalEdit(null);setPaste('');setImportRows(null);setNotice('')
  }
  const importView=()=>h(React.Fragment,null,
    group('MCP 配置 JSON',h('textarea',{style:{...field,width:'100%',boxSizing:'border-box'},rows:7,'aria-label':'MCP 配置 JSON',value:paste,
      spellCheck:false,autoComplete:'off',disabled:busy,onChange:e=>{setPaste(e.target.value);setImportRows(null);setNotice('')}})),
    h('div',null,button('预览配置',inspect,!paste.trim()||busy)),
    importRows?.length>0&&h('section',{style:stack,'aria-label':'待导入服务器'},
      ...importRows.map(r=>{
        const problem=importProblem(r)
        const displayName=r.name||`第 ${r.index+1} 项`
        return h('section',{key:r.index,style:{...stack,...surface,padding:12}},
          h('label',{style:toolbar},h('input',{type:'checkbox',checked:r.selected,disabled:busy||!!problem,
            'aria-label':`导入：${displayName}`,onChange:e=>changeRow(r.index,row=>({...row,selected:e.target.checked}))}),
            h('strong',{style:{overflowWrap:'anywhere'}},displayName),
            r.entry&&h(Tag,{tone:'quiet'},r.entry.transport==='stdio'?'本地 stdio':'HTTP')),
          r.selected&&r.needsName&&group('服务名称',h(Input,{value:r.name,'aria-label':'服务名称',disabled:busy,
            onChange:e=>changeRow(r.index,row=>({...row,name:e.target.value.trim()}))})),
          problem?empty(problem):h(React.Fragment,null,
            empty(r.entry.transport==='stdio'?`命令：${r.entry.command.split(/[\\/]/).at(-1)} · ${r.entry.args.length} 个参数`:`地址：${new URL(r.entry.url).origin}`),

            r.selected&&r.refs.length>0&&h('div',{style:stack},...r.refs.map(ref=>{
              const value=r.bindings[ref.token]
              return h('div',{key:ref.token,style:stack},
                group(`凭据引用：${ref.token}`,h(Input,{value:value.name,'aria-label':`凭据引用：${ref.token}`,disabled:busy,autoComplete:'off',
                  placeholder:'已有 DSH 凭据名称（不是密钥）',
                  onChange:e=>changeRow(r.index,row=>({...row,bindings:{...row.bindings,[ref.token]:{name:e.target.value,checked:false}}}))})),
                h('div',{style:toolbar},button(`检查凭据：${ref.token}`,()=>verifyCredential(r,ref.token),busy||!isRefName(value.name.trim())),
                  value.checked&&h(Tag,{tone:'info'},'已验证')))
            }))))
      })),
    empty(notice||'粘贴配置不会运行服务器。不要粘贴明文密钥。'),
    h('div',{style:toolbar},button('取消',closeEditor,busy),button('导入所选服务',saveImport,
      busy||!!mcpConfigProblem||!selectedImports.length||selectedImports.some(r=>!readyRow(r)),'primary')))
  const editor=edit && h('section',{style:{...stack,...surface,padding:16},'aria-label':edit.original===null?'添加 MCP 服务器':`编辑 ${edit.name}`},
    h('div',null,back(edit.original===null?'返回 MCP 列表':'返回服务器详情',closeEditor)),
    viewTitle(edit.original===null?'添加 MCP 服务器':`编辑 ${edit.name}`),
    edit.original===null&&h('div',{style:{width:270,maxWidth:'100%'}},h(SegmentedTabs,{size:'sm',label:'添加方式',value:addMode,
      items:[{value:'manual',label:'手动填写',id:key+'manual',panelId:key+'manual-panel'},{value:'json',label:'JSON 导入',id:key+'json',panelId:key+'json-panel'}],
      onChange:value=>{if(!busy){setAddMode(value);setNotice('')}}})),
    h('div',{id:key+addMode+'-panel',role:edit.original===null?'tabpanel':undefined,
      'aria-labelledby':edit.original===null?key+addMode:undefined,style:stack},
      edit.original===null&&addMode==='json'?importView():h(React.Fragment,null,
        group('名称',h(Input,{value:edit.name,disabled:edit.original!==null,onChange:e=>setEdit({...edit,name:e.target.value})})),
        h('fieldset',{style:{...toolbar,border:0,padding:0,margin:0},disabled:edit.original!==null||busy},h('legend',null,'传输方式'),
          ...[['stdio','本地 stdio'],['streamable-http','HTTP']].map(([value,label])=>h('label',{key:value},h('input',{
            type:'radio',name:key+'-transport',value,checked:edit.transport===value,
            onChange:()=>setEdit({...edit,transport:value,value:'',args:'',importedArgs:undefined})
          }),label))),
        group(edit.transport==='stdio'?'启动命令':'HTTP 地址',h(Input,{value:edit.value,onChange:e=>setEdit({...edit,value:e.target.value})})),
        edit.transport==='stdio'&&group('参数（每行一个）',h('textarea',{style:field,value:edit.args,onChange:e=>setEdit({...edit,args:e.target.value,importedArgs:undefined}),rows:4})),
        empty(notice || '新增服务器默认停用；凭据可通过 JSON 导入绑定。'),
        h('div',{style:toolbar},button('取消',closeEditor,busy),button('保存',save,busy||!!mcpConfigProblem,'primary')))))
  const configOf=name=>Object.hasOwn(config,name)?config[name]:null
  const isEditable=c=>!!c && mc.writable
  const modeOf=name=>autoOnDemand.includes(name)?'auto':onDemand.includes(name)?'manual':'always'
  const connectOf=s=>statusLabels[s.status.state]||s.status.state
  const enable=(name,c,next)=>{
    if(next&&c.transport==='stdio'&&!window.confirm('启用会启动已保存的本地命令。确认继续？')) return
    void action(()=>mutate(mcpForm,mc,[{op:'set',path:['servers',name,'enabled'],value:next}],'已保存。'))
  }
  const test=(name,c)=>{
    if(c.transport==='stdio'&&!window.confirm('测试会启动已保存的本地命令。确认继续？')) return
    void action(async()=>{
      const v=unwrap(await manager.probe(name,AbortSignal.timeout(35000)))
      return v.ok?(v.closeConfirmed&&!v.cleanupError?`测试通过：发现 ${v.toolNames.length}${v.truncated?'+':''} 个工具。`:'工具发现成功，但连接清理未确认。'):`测试失败：${v.stage==='connect'?'连接':'工具发现'}阶段。`
    })
  }
  const changeMode=(name,next)=>void action(()=>mutate(policyForm,policy,[
    {op:'set',path:['onDemand'],value:[...onDemand.filter(n=>n!==name),...(next==='manual'?[name]:[])]},
    {op:'set',path:['autoOnDemand'],value:[...autoOnDemand.filter(n=>n!==name),...(next==='auto'?[name]:[])]},
  ],'已保存。请用新会话验证。'))
  const mcpList=h(React.Fragment,null,viewTitle('MCP 服务器'),toolbarView,
    mcpConfigProblem && mcpConfigProblem!==notice && empty(mcpConfigProblem),
    !manager||mcpFailed?empty('无法读取 MCP 服务器，请刷新重试。'):servers===null?empty('正在读取 MCP 服务器…'):!servers.length?empty('还没有配置 MCP 服务器。'):!rows.length?empty('没有匹配的 MCP 服务器。'):null,
    rows.length>0&&listBox(rows.map((s,i)=>{
      const c=configOf(s.name)
      return rowItem(s.name,i,
        h('div',{style:grow},button(s.name,()=>{setNotice('');setMcpDetail(s.name)},busy,'ghost'),
          h('p',{style:muted},connectOf(s),c?' · '+loadingLabels[modeOf(s.name)]:' · 外部来源（只读）')),
        isEditable(c)&&h(Switch,{checked:c.enabled!==false,label:`启用 MCP：${s.name}`,onChange:next=>enable(s.name,c,next),disabled:busy}))
    })))
  const mcpDetailView=()=>{
    const s=(servers||[]).find(item=>item.name===mcpDetail),c=configOf(mcpDetail)
    return h('section',{style:{...stack,...surface,padding:16}},
      h('div',null,back('返回 MCP 列表',()=>{setMcpDetail(null);setNotice('')})),
      viewTitle(mcpDetail),
      !s?empty('此服务当前不可用。请返回列表刷新。'):h(React.Fragment,null,
        empty([connectOf(s),c?.transport,c?null:'外部来源（只读）',s.status.toolCount===undefined?null:`${s.status.toolCount} 个工具`].filter(Boolean).join(' · ')),
        c&&group('加载方式',h('select',{style:field,'aria-label':'加载方式',value:modeOf(s.name),disabled:busy||!policy.writable,onChange:e=>changeMode(s.name,e.target.value)},
          ...Object.entries(loadingLabels).map(([value,label])=>h('option',{key:value,value},label)))),
        c&&empty('手动按需用 /mcp-load；自动按需由模型按需加载到当前会话。实际工具调用仍遵循 DSH 权限。'),
        h('div',{style:toolbar},
          isEditable(c)&&button('编辑',()=>beginEdit({name:s.name,transport:c.transport,value:c.transport==='stdio'?c.command:c.url,args:(c.args||[]).join('\n'),importedArgs:c.args,original:c,revision:mc.revision}),busy),
          c&&button('测试连接',()=>test(s.name,c),busy))))
  }
  const skillEnabled=s=>s.modelInvocable||s.userInvocable
  const skillMode=s=>!skillEnabled(s)?'已停用':s.modelInvocable?(s.userInvocable?'模型可发现':'仅模型'):'仅手动'
  const toggle=(s,next)=>{
    if(!next&&!window.confirm(`停用 ${s.name}？模型和 /技能名 都将无法调用；其他使用此文件的工作区也会受到影响。`)) return
    void action(async()=>{
      const {status}=unwrap(await toggleSkill(s.workspaceId,s.name,s.version,next))
      setRevision(r=>r+1)
      return ({saved:next?'已恢复停用前的调用方式。':'技能已停用。',stale:'技能文件已变化，列表已刷新。请核对后重试。',readonly:'当前技能不可写。',unsupported:'此技能的调用配置无法安全改写，文件未修改。'})[status]
    })
  }
  const skillSwitch=s=>s.version&&toggleSkill
    ?h(Switch,{checked:skillEnabled(s),label:`启用技能：${s.name}（${s.label}）`,disabled:busy,onChange:next=>toggle(s,next)})
    :h(Tag,{tone:'quiet'},'只读')
  const chosen=skillDetail
  const skill=skills.find(s=>s.key===chosen?.key)
  const openSkill=s=>{setNotice('');setSkillDetail({key:s.key,name:s.name})}
  const skillButton=s=>h(Button,{variant:'ghost',size:'sm',onClick:()=>openSkill(s),disabled:busy,
    'aria-label':`${s.name}（${s.label}）`,style:{maxWidth:'100%',height:'auto',minHeight:28,whiteSpace:'normal',overflowWrap:'anywhere'}},s.name)
  const skillRows=rows=>listBox(rows.map((s,i)=>rowItem(s.key,i,
    h('div',{style:grow},skillButton(s),h('p',{style:muted},s.description)),
    h('div',{style:toolbar},h(Tag,{tone:'quiet'},s.label),h(Tag,{tone:skillEnabled(s)?'info':'neutral'},skillMode(s)),skillSwitch(s)))))
  const activeGroup=groups.find(g=>g.id===category)??groups[0]
  const searching=!!search.skills.trim()
  const results=searching?skills.filter(s=>matches(s.name,s.description,s.label)):[]
  const pending=!!readSources&&(!currentCatalog||currentCatalog.pending>0)
  const failures=[...(currentCatalog?.results.values()??[])].filter(value=>value===null).length
  const showCount=(label,count)=>h('h4',{style:{...title,fontSize:14}},`${label}（${count}）`)
  const skillSummary=h('section',{style:stack,'aria-label':'已安装技能概览'},
    showCount('已安装',skills.length),h('ul',{style:{...surface,display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,250px),1fr))',
      listStyle:'none',margin:0,padding:8,gap:6}},...skills.slice(0,6).map(s=>h('li',{key:s.key,style:{padding:'2px 6px',minWidth:0,display:'grid',justifyItems:'start'}},
      skillButton(s),h('span',{style:{...muted,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap',maxWidth:'100%'},title:s.description},`${s.label} · ${s.description}`)))))
  const skillsView=chosen?h('section',{style:{...stack,...surface,padding:16}},
    h('div',null,back('返回 Skills 列表',()=>{setSkillDetail(null);setNotice('')})),viewTitle(chosen.name),
    !skill?empty(pending?'正在读取技能…':'此技能当前不可用。'):h(React.Fragment,null,
      h('div',{style:toolbar},h(Tag,{tone:'info'},skill.label),h(Tag,{tone:'neutral'},skillMode(skill)),skillSwitch(skill)),
      h('p',{style:{...muted,overflowWrap:'anywhere'}},skill.description),
      skill.path&&h(React.Fragment,null,h('p',{style:{...muted,overflowWrap:'anywhere'}},skill.path),
        h('div',null,button('定位技能文件',()=>action(async()=>{
          const v=unwrap(await ctx.remote.session.openWorkspacePath({path:skill.path,action:'reveal'}))
          return v?.opened===false?'此环境无法定位本地文件。':'已请求 DSH 定位文件。'
        }),busy)))))
    :h(React.Fragment,null,viewTitle('Skills'),toolbarView,
      (!readSources||(failures>0&&!skills.length&&!pending))?empty('无法读取技能目录，请刷新重试。')
        : pending?empty(skills.length?'正在读取更多技能…':'正在读取技能…'):null,
      (workspaceState.state==='error'||(failures>0&&skills.length>0))&&empty('有部分来源未能读取；已读取的技能仍可使用。'),
      !pending&&readSources&&!failures&&!skills.length&&empty('没有已发现的技能。'),
      searching?h(React.Fragment,null,showCount('搜索结果',results.length),results.length?skillRows(results):!pending&&empty('没有匹配的技能。'))
        :skills.length?h(React.Fragment,null,skillSummary,
          h('div',{style:toolbar,role:'group','aria-label':'技能来源'},...groups.map(g=>h(Button,{key:g.id,size:'sm',
            variant:g===activeGroup?'primary':'ghost','aria-pressed':g===activeGroup,disabled:busy,
            style:{maxWidth:'100%',height:'auto',minHeight:28,whiteSpace:'normal',overflowWrap:'anywhere'},
            onClick:()=>{setCategory(g.id);setNotice('')}},g.label))),
          h('section',{style:stack,'aria-label':`${activeGroup.label}技能`},skillRows(activeGroup.skills))):null)
  return h('section',{style:{display:'grid',gap:12,minWidth:0,maxWidth:720}},
    h('h2',{style:title},'MCP 与 Skills'),
    h('div',{style:{width:220,maxWidth:'100%'}},h(SegmentedTabs,{size:'sm',label:'MCP 与 Skills',items:[{value:'mcp',label:'MCP',id:key+'m',panelId:key+'mp'},{value:'skills',label:'Skills',id:key+'s',panelId:key+'sp'}],value:tab,
      onChange:value=>{if(!busy){setNotice('');setTab(value)}}})),
    notice&&(tab!=='mcp'||!edit)&&empty(notice),
    h('div',{id:key+(tab==='mcp'?'mp':'sp'),role:'tabpanel','aria-labelledby':key+(tab==='mcp'?'m':'s'),style:{display:'grid',gap:10}},tab==='mcp'?(edit?editor:mcpDetail?mcpDetailView():mcpList):skillsView))
}

module.exports = {
  inject:['slots','remote','configForms','workspaces','remote.mcpManager','remote.session','remote.credentials'],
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
      const readSources=(id,signal)=>scope.remote[catalogNamespace].listWorkspace(id,signal)
      register(scope,readSources,(id,name,version,enabled)=>scope.remote[catalogNamespace].toggleWorkspace(id,name,version,enabled))
    })
  }
}
