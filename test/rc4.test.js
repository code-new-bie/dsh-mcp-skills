import test from 'node:test'
import assert from 'node:assert/strict'
import { editSkillFlags, isManagedDisabled } from '../src/skill-toggle.js'
import { exposedNames } from '../src/policy.js'

test('disable and enable preserves existing invocation policy and byte-for-byte body',()=>{
  for(const source of [
    '---\nname: sample\ndescription: Example\n---\nBody\n',
    '---\r\nname: sample\r\ndescription: Example\r\ndisable-model-invocation: yes # manually allowed\r\n---\r\nContent\r\n',
    '---\nname: sample\ndescription: Example\nuser-invocable: false\n---\nBody\n',
  ]) {
    const disabled=editSkillFlags(source,false)
    assert.ok(isManagedDisabled(disabled))
    assert.equal(editSkillFlags(disabled,true),source)
  }
  assert.equal(editSkillFlags('---\nname: sample\ndescription: Example\n"disable-model-invocation": true\n---\nBody\n',false),null)
  assert.equal(editSkillFlags('---\nname: sample\ndescription: Example\ndisable-model-invocation: true\nuser-invocable: false\n---\nBody\n',true),null)
})

test('a dormant short namespace does not conceal an unrelated longer namespace',()=>{
  assert.deepEqual(exposedNames(['mcp__a__one','mcp__a__b__two'],['a'],new Set(),['a','a__b']),['mcp__a__b__two'])
})
