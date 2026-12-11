import assert from 'node:assert/strict'
import { Context } from '@deepseek-ai/cordis'
import Llm, { LlmAdapter, createUserMessage } from '@deepseek-ai/dsh-llm'
import Sessions, { SessionId } from '@deepseek-ai/dsh-session'
import Projection from '@deepseek-ai/dsh-session-projection'
import Prompt from '@deepseek-ai/dsh-system-prompt'
import Tools from '@deepseek-ai/dsh-tools'
import * as Native from '@deepseek-ai/dsh-tool-executor-native'
import Agents from '@deepseek-ai/dsh-agent'
import Loop from '@deepseek-ai/dsh-agent-loop'
import Commands from '@deepseek-ai/dsh-commands'
import Typert from '@deepseek-ai/dsh-typert-registry'
import * as Plugin from '../src/index.js'

const ctx=new Context()
const requests=[]
class Fixture extends LlmAdapter {
  async resolveModel(provider,id) { return { provider,id,name:id } }
  async *stream(options) {
    requests.push((options.tools || []).map(t=>t.name).sort())
    const block={type:'text',text:'ok'}
    yield {type:'block-start',index:0,blockType:'text'}
    yield {type:'text-delta',index:0,text:'ok'}
    yield {type:'block-end',index:0,block}
    yield {type:'finish',reason:{kind:'stop'}}
  }
}
try {
  for(const plugin of [Llm,Sessions,Projection,Prompt,Tools,Native,Agents,Typert,Commands]) await ctx.plugin(plugin,{})
  await ctx.plugin(Loop,{agents:[]})
  await ctx.plugin(Plugin,{onDemand:['demo']})
  ctx.llm.registerAdapter(['fixture'],new Fixture())
  const t=name=>({name,description:name,parameters:{type:'object',properties:{}},output:{schema:{type:'string'},render:(_,text)=>[{type:'text',text}]},execute:async()=>name})
  ctx.tools.register(t('ordinary'))
  const dispose=ctx.tools.register(t('mcp__demo__echo'))
  const a=await ctx.agentLoop.create(SessionId('test-a'),{provider:'fixture',model:'fixture'})
  const b=await ctx.agentLoop.create(SessionId('test-b'),{provider:'fixture',model:'fixture'})
  const send=async(agent,expected)=>{
    const before=requests.length
    agent.followup(createUserMessage({content:[{type:'text',text:'hello'}],source:{kind:'user'}}))
    await agent.whenIdle()
    assert.equal(requests.length,before+1)
    assert.deepEqual(requests.at(-1),expected)
  }
  const cmd=async(agent,line)=>assert.equal((await ctx.commands.execute(agent,line,[],new AbortController().signal))?.result.kind,'success')
  await send(a,['ordinary'])
  await send(b,['ordinary'])
  await cmd(a,'/mcp-load demo')
  await send(a,['mcp__demo__echo','ordinary'])
  await send(b,['ordinary'])
  dispose()
  ctx.tools.register(t('mcp__demo__updated'))
  await send(a,['mcp__demo__updated','ordinary'])
  await send(b,['ordinary'])
  await cmd(a,'/mcp-unload demo')
  await send(a,['ordinary'])
  console.log('PASS: actual rc.5 AgentLoop requests and command lifecycle (7 fixture requests)')
}finally{await ctx.fiber.dispose()}
