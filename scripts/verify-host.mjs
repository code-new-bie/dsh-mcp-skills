import assert from 'node:assert/strict'
import { Context } from '@deepseek-ai/cordis'
import { createScope } from '@deepseek-ai/dsh-scope'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import Tools from '@deepseek-ai/dsh-tools'
import { createPolicy } from '../src/policy.js'

const ctx=new Context()
await ctx.plugin(SystemPrompt,{})
await ctx.plugin(Tools)
const tool=name=>({name,description:name,parameters:{type:'object',properties:{}},output:{schema:{type:'string'},render:(_,text)=>[{type:'text',text}]},execute:async()=>name})
async function agent(id){
  const key={id}
  await ctx.plugin(Object.assign(inner=>{key.ctx=createScope(inner,key).ctx},{inject:['tools','systemPrompt']}))
  return key
}
const policy=createPolicy(()=>ctx.tools.definitions().map(t=>t.name),()=>['demo'])
const off=ctx.on('tools/change',()=>policy.refresh())
const names=async agent=>{
  const set=await ctx.tools.resolve({agent,modelSelection:{provider:'fixture',model:'fixture'},signal:new AbortController().signal})
  try { return ctx.tools.schemas(agent,set).map(t=>t.name).sort() } finally {set.dispose()}
}
try{
  ctx.tools.register(tool('ordinary'))
  const unmount=ctx.tools.register(tool('mcp__demo__echo'))
  const a=await agent('A'), b=await agent('B')
  policy.add(a);policy.add(b)
  assert.deepEqual(await names(a),['ordinary'])
  assert.deepEqual(await names(b),['ordinary'])
  policy.set(a,'demo',true)
  assert.deepEqual(await names(a),['mcp__demo__echo','ordinary'])
  assert.deepEqual(await names(b),['ordinary'])
  unmount()
  ctx.tools.register(tool('mcp__demo__new'))
  assert.deepEqual(await names(a),['mcp__demo__new','ordinary'])
  assert.deepEqual(await names(b),['ordinary'])
  policy.set(a,'demo',false)
  assert.deepEqual(await names(a),['ordinary'])
  const c=await agent('C');policy.add(c)
  assert.deepEqual(await names(c),['ordinary'])
  console.log('DSH rc.5 real ToolRuntime: isolated A/B schema sets, reconnect, unload, new agent PASS')
}finally{off();policy.dispose();await ctx.fiber.dispose()}
