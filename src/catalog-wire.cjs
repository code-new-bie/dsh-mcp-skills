// The Host Registry and browser Remote share these descriptors.
const catalogNamespace='dshMcpSkillsCatalog'
const packageName='dsh-mcp-skills'
const isText=value=>typeof value==='string'
const bool=value=>typeof value==='boolean'
const codec=(name,valid)=>({
  mode:'strict',typeSymbol:`${packageName}#${name}`,
  create:()=>({parse(value){if(!valid(value))throw new TypeError(`Invalid ${name}`);return value}}),
})
const param=(name,parser)=>({name,wire:name,source:'json',codec:parser})
const workspace=param('workspaceId',codec('WorkspaceId',v=>isText(v)&&v.length<=128))
const method=(name,parameters,result)=>({
  id:`${packageName}#${catalogNamespace}/${name}`,
  service:catalogNamespace,namespace:catalogNamespace,method:name,parameters,result,
  invocation:{kind:'direct'},cancellation:{parameter:'signal'},
})
const optionalString=v=>v===undefined||isText(v)
const item=s=>s&&isText(s.name)&&isText(s.description)&&isText(s.source)
  && bool(s.modelInvocable)&&bool(s.userInvocable)&&optionalString(s.path)&&optionalString(s.version)
const list=method('listWorkspace',[workspace],codec('Catalog',v=>v&&isText(v.cwd)&&Array.isArray(v.skills)&&v.skills.every(item)))
const toggle=method('toggleWorkspace',[
  workspace,
  param('skillName',codec('SkillName',v=>isText(v)&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v)&&v.length<=256)),
  param('version',codec('FileVersion',v=>isText(v)&&/^[a-f0-9]{64}$/.test(v))),
  param('enabled',codec('Enabled',bool)),
],codec('ToggleOutcome',v=>v&&['saved','stale','readonly','unsupported'].includes(v.status)))
const catalogRemote={package:packageName,descriptors:[list,toggle]}
module.exports={catalogNamespace,catalogRemote}
