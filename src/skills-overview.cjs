const projectSources=new Set(['project-dsh','project-agents'])
const userSources=new Set(['user-dsh','user-agents'])

async function loadSkillsOverview(workspaces,read,signal,report) {
  const targets=[{workspaceId:''},...workspaces]
  const results=new Map()
  let offset=0
  const publish=()=>report({results:new Map(results),pending:targets.length-results.size})
  const worker=async()=>{
    while(!signal.aborted && offset<targets.length) {
      const id=targets[offset++].workspaceId
      try {
        const {skills}=await read(id,signal)
        if(signal.aborted) return
        results.set(id,skills.filter(s=>projectSources.has(s.source)===!!id))
      } catch {
        if(signal.aborted) return
        results.set(id,null)
      }
      publish()
    }
  }
  await Promise.all(Array.from({length:Math.min(3,targets.length)},worker))
}

function skillGroups(workspaces,results) {
  const global=results.get('')??[]
  const make=(id,label,workspaceId,skills)=>({
    id,label,skills:skills.map(s=>({...s,workspaceId,label,key:JSON.stringify([workspaceId,s.name])})),
  })
  const labels=new Map()
  for(const w of workspaces) labels.set(w.title,(labels.get(w.title)??0)+1)
  return [
    make('user','用户','',global.filter(s=>userSources.has(s.source))),
    make('system','内置','',global.filter(s=>s.source==='bundled')),
    ...workspaces.map(w=>make(`project:${w.workspaceId}`,labels.get(w.title)>1?`${w.title} · ${w.path}`:w.title,w.workspaceId,results.get(w.workspaceId)??[])),
    make('other','其他来源','',global.filter(s=>s.source!=='bundled'&&!userSources.has(s.source))),
  ].filter(g=>g.skills.length>0)
}
module.exports={loadSkillsOverview,skillGroups}
