import { test } from 'node:test'
import assert from 'node:assert/strict'
import { exposedNames, createPolicy, isServerName } from '../src/policy.js'

test('filters only configured namespaces, not ordinary tools or similarly named servers', () => {
  assert.deepEqual(exposedNames(['read','mcp__foo__get','mcp__foo-other__get'],['foo'],new Set()),['mcp__foo-other__get','read'])
  assert.equal(isServerName('foo; read'),false)
})

test('session-local load, future tools, unload and disposal', () => {
  const names=['read','mcp__demo__list']
  const masks=new Map()
  const agent=()=>{const key={ctx:{tools:{restrict({allow}){const m=new Set(allow);masks.get(key).add(m);policy.refresh();return()=>{masks.get(key).delete(m);policy.refresh()}}}}};masks.set(key,new Set());return key}
  const policy=createPolicy(()=>names,()=>['demo'])
  const a=agent(),b=agent()
  const visible=key=>names.filter(n=>[...masks.get(key)].every(m=>m.has(n)))
  policy.add(a);policy.add(b)
  assert.deepEqual(visible(a),['read'])
  assert.equal(policy.set(a,'demo',true),true)
  assert.deepEqual(visible(a),names)
  assert.deepEqual(visible(b),['read'])
  names.push('mcp__demo__new')
  assert.deepEqual(visible(b),['read'])
  policy.refresh()
  assert.deepEqual(visible(a),names)
  assert.deepEqual(visible(b),['read'])
  policy.set(a,'demo',false)
  assert.deepEqual(visible(a),['read'])
  policy.remove(a);policy.add(a)
  assert.deepEqual(visible(a),['read'])
  policy.dispose()
  assert.deepEqual(visible(b),names)
})
