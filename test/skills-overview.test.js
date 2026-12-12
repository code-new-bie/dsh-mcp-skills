import test from 'node:test'
import assert from 'node:assert/strict'
import {loadSkillsOverview,skillGroups} from '../src/skills-overview.cjs'
const project=(id,title='Example')=>({workspaceId:id,title,path:`/test/${id}`})
const item=(name,source,version)=>({name,source,version})
const projects=[project('a'),project('b'),project('empty','Empty'),project('broken','Broken')]
const global=[item('shared','user-agents','global'),item('baseline','bundled')]
test('scopes same-name definitions by workspace, hides empty projects, and retains partial results',async()=>{
  let state,active=0,peak=0,globalCalls=0
  await loadSkillsOverview(projects,async id=>{
    peak=Math.max(peak,++active)
    await Promise.resolve()
    active--
    if(id==='') {globalCalls++;return {skills:global}}
    if(id==='broken') throw new Error('unavailable')
    return {skills:[...global,...(id==='empty'?[]:[item('review','project-dsh',id)])]}
  },new AbortController().signal,snapshot=>{state=snapshot})
  assert.equal(globalCalls,1)
  assert.equal(peak,3)
  assert.equal(state.pending,0)
  assert.equal(state.results.get('broken'),null)
  const groups=skillGroups(projects,state.results)
  assert.deepEqual(groups.map(g=>g.label),['用户','内置','Example · /test/a','Example · /test/b'])
  const entries=groups.flatMap(g=>g.skills)
  assert.deepEqual(entries.map(s=>[s.name,s.workspaceId,s.version]),[
    ['shared','','global'],['baseline','',undefined],['review','a','a'],['review','b','b'],
  ])
  assert.equal(new Set(entries.map(s=>s.key)).size,entries.length)
})
test('does not publish a result after the view is cancelled',async()=>{
  const abort=new AbortController()
  let calls=0
  await loadSkillsOverview(projects,async()=>{calls++;abort.abort();return {skills:global}},abort.signal,
    ()=>assert.fail('cancelled result must not publish'))
  assert.equal(calls,1)
})
