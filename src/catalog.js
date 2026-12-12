import { createHash } from 'node:crypto'
import { isAbsolute, relative, resolve } from 'node:path'
import { TypertRemoteService, RemoteError } from '@deepseek-ai/dsh-typert-protocol'
import { catalogNamespace, catalogRemote } from './catalog-wire.cjs'
import { editSkillFlags, isManagedDisabled } from './skill-toggle.js'

const localSources=new Set(['project-dsh','project-agents','user-dsh','user-agents'])
const maxBytes=1024*1024
const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true})
const isEnabled=s=>s.invocation.modelInvocable || s.invocation.userInvocable

class SkillSources extends TypertRemoteService {
  constructor(ctx) { super(ctx,catalogNamespace) }

  owner(method) {
    if (this.ctx.invocation?.peer.principal.kind!=='owner') {
      throw new RemoteError('remote-access/denied','Only the host owner can manage these skills',{action:`${catalogNamespace}/${method}`,reason:'owner-only'})
    }
  }

  async read(workspaceId,signal) {
    signal.throwIfAborted()
    const registry=this.ctx.get('skills')
    if(!registry) throw new Error('Skill registry unavailable')
    let cwd
    if(workspaceId!=='') {
      const workspace=this.ctx.get('workspaceRegistry')?.get(workspaceId)
      const fs=this.ctx.get('fs')
      if(!workspace||!fs||!isAbsolute(workspace.path)) throw new Error('Workspace unavailable')
      const directory=await fs.resolve(workspace.path,{signal})
      const canonical=fs.processPath(directory)
      if(relative(workspace.path,canonical)!=='' || (await fs.stat(directory,signal))?.type!=='directory') {
        throw new Error('Workspace directory unavailable')
      }
      cwd=workspace.path
    }
    // Web/Desktop mount filesystem skills in their preset, not in the host layer.
    // A scope lease uses the configured default without creating a chat/Agent.
    await using lease=await this.ctx.get('agentPresets')?.acquireScope()
    return {cwd:cwd??'',items:await registry.list({cwd,scope:lease?.key,signal})}
  }

  async editable(skill, cwd, signal) {
    const fs=this.ctx.get('fs')
    const path=skill?.path
    const base=skill?.resourceBase
    if(!fs || skill?.provider!=='filesystem'||!localSources.has(skill.source)||!path||!isAbsolute(path)
      ||base?.kind!=='directory'||!isAbsolute(base.path)||fs.processPathFromHostPath(path)!==path) return null
    const [target,dir]=await Promise.all([fs.resolve(path,{signal}),fs.resolve(base.path,{signal})])
    const rel=relative(fs.processPath(dir),fs.processPath(target))
    if(!rel||rel.startsWith('..')||isAbsolute(rel)||relative(resolve(base.path),fs.processPath(dir))!==''
      || !fs.contains(dir,target)) return null
    const entry=await fs.lstat(path,{},signal)
    const info=await fs.stat(target,signal)
    if(entry?.type!=='file'||info?.type!=='file'||info.size===undefined||info.size>maxBytes) return null
    const version=createHash('sha256').update(JSON.stringify([cwd,target.targetKey,info.version])).digest('hex')
    return {fs,target,info,version}
  }

  async listWorkspace(workspaceId,signal) {
    this.owner('listWorkspace')
    const {cwd,items}=await this.read(workspaceId,signal)
    const skills=[]
    for(const s of items) {
      signal.throwIfAborted()
      let version
      try {
        const file=await this.editable(s,cwd,signal)
        if(file && (isEnabled(s) || isManagedDisabled(decoder.decode(await file.fs.readByteRange(file.target,{offset:0,length:16384},signal))))) version=file.version
      } catch { signal.throwIfAborted() }
      skills.push({name:s.name,description:s.description,source:s.source,modelInvocable:s.invocation.modelInvocable,
        userInvocable:s.invocation.userInvocable,...(s.path?{path:s.path}:{}),...(version?{version}:{})})
    }
    return {cwd,skills}
  }

  async toggleWorkspace(workspaceId,name,version,enabled,signal) {
    this.owner('toggleWorkspace')
    const {cwd,items}=await this.read(workspaceId,signal)
    const skill=items.find(s=>s.name===name)
    try {
      const file=await this.editable(skill,cwd,signal)
      if(!file) return {status:'readonly'}
      if(file.version!==version || isEnabled(skill)===enabled) return {status:'stale'}
      const {fs,target,info}=file
      const old=decoder.decode(await fs.readBytes(target,signal,maxBytes))
      const next=editSkillFlags(old,enabled)
      if(!next||next===old) return {status:'unsupported'}
      const saved=await fs.writeText(target,next,{kind:'replaceIfVersion',version:info.version},signal)
      this.ctx.emit('fs/observed',target,{kind:'present',version:saved.version},{name:'edit'})
      return {status:'saved'}
    } catch(error) {
      signal.throwIfAborted()
      if(error?.code==='FS_STALE_VERSION') return {status:'stale'}
      return {status:'readonly'}
    }
  }
}

export function installSkillSources(ctx) {
  ctx.inject(['typert','workspaceRegistry','skills'],scope=>{
    new SkillSources(scope)
    return scope.typert.register({package:catalogRemote.package,face:'host',schemas:[],
      model:{services:[],events:[],objects:[]},invocations:catalogRemote.descriptors})
  })
}
