import test from 'node:test'
import assert from 'node:assert/strict'
import { inspectMcpJson, materializeMcp } from '../src/mcp-form.cjs'

test('recognizes mixed multi-server JSON, cwd, args, env and headers',()=>{
  const entries=inspectMcpJson(JSON.stringify({mcpServers:{
    local:{type:'stdio',command:'C:/Program Files/mcp.exe',args:['a b',''],cwd:'C:/mcp',env:{KEY:'${LOCAL_KEY}',NODE_ENV:'production'},enabled:true},
    remote:{type:'http',url:'https://example.com/mcp',headers:{Authorization:'Bearer ${env:REMOTE_TOKEN}',Accept:'application/json'}}
  }}))
  assert.deepEqual(entries.map(r=>[r.name,r.entry.transport,r.refs[0].suggested]),[
    ['local','stdio','LOCAL_KEY'],['remote','streamable-http','REMOTE_TOKEN']])
  assert.deepEqual(materializeMcp(entries[0],{LOCAL_KEY:'BOUND'}),{transport:'stdio',command:'C:/Program Files/mcp.exe',
    args:['a b',''],cwd:'C:/mcp',enabled:false,env:{KEY:'${credential:BOUND}',NODE_ENV:'production'}})
  assert.deepEqual(materializeMcp(entries[1],{'env:REMOTE_TOKEN':'API_TOKEN'}).headers,{
    Authorization:'Bearer ${credential:API_TOKEN}',Accept:'application/json'})
  assert.throws(()=>materializeMcp(entries[1],{}),/绑定/)
})
test('detects VS Code settings and both single-entry shapes',()=>{
  const [r]=inspectMcpJson('{"servers":{"remote":{"url":"https://example.com/mcp","headers":{"X-Api-Key":"${input:project-token}"}}},"inputs":[{"id":"project-token","type":"promptString","password":true}]}')
  assert.equal(r.name,'remote')
  assert.equal(r.refs[0].token,'input:project-token')
  assert.equal(inspectMcpJson('{"demo":{"url":"https://example.test/mcp","transport":"streamableHttp"}}')[0].name,'demo')
  assert.equal(inspectMcpJson('{"name":"demo","command":"node"}')[0].entry.transport,'stdio')
  assert.equal(inspectMcpJson('{"command":"node"}')[0].name,'')
})
test('reports per-entry errors without echoing secret values',()=>{
  for(const entry of [
    {command:'node',args:[3]}, {command:'node',args:null}, {url:'https://u:p@example.test'},
    {url:'https://example.test/mcp?api_key=plain-secret'}, {url:'http://remote.test/mcp',headers:{Authorization:'Bearer ${TOKEN}'}},
    {url:'https://example.test',type:'sse'}, {url:'https://example.test',headers:{Authorization:'Bearer plain-secret'}},
    {command:'node',env:{TOKEN:'plain-secret'}}, {url:'https://example.test',headers:{token:'${NAME}',TOKEN:'${OTHER}'}},
    {command:'node',envFile:'foo'},{command:'node',args:['--token=plain-secret']},
  ]) {
    const [good,bad]=inspectMcpJson(JSON.stringify({mcpServers:{good:{command:'node'},bad:entry}}))
    assert.ok(good.entry)
    assert.ok(bad.error)
    assert.doesNotMatch(bad.error,/plain-secret/)
  }
  assert.ok(inspectMcpJson('{"mcpServers":{"__proto__":{"command":"node"}}}')[0].error)
  assert.throws(()=>inspectMcpJson('{"mcpServers":{"test":{"command":"node"},"tes\\u0074":{"url":"http://other.test"}}}'),/重复/)
  assert.throws(()=>inspectMcpJson('{"servers":{},"mcpServers":{}}'),/不能同时/)
  assert.throws(()=>inspectMcpJson('{"servers":{},"inputs":[{"id":"cmd","type":"command"}]}'),/不会执行/)
})
