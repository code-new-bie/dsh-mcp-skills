// Identical descriptor for the Host Registry and the browser Remote.
const catalogNamespace = 'dshMcpSkillsCatalog'
const catalogPackage = 'dsh-mcp-skills'
const textCodec = (name, valid) => ({
  mode: 'strict',
  typeSymbol: `${catalogPackage}#${name}`,
  create: () => ({ parse(value) {
    if (!valid(value)) throw new TypeError(`Invalid ${name}`)
    return value
  } }),
})
const catalogText = value => typeof value === 'string'
const catalogRow = row => row && catalogText(row.name) && catalogText(row.description)
  && catalogText(row.source) && typeof row.modelInvocable === 'boolean'
  && (row.path === undefined || catalogText(row.path))
const catalogDescriptor = {
  id: `${catalogPackage}#${catalogNamespace}/list`,
  namespace: catalogNamespace, service: catalogNamespace, method: 'list',
  invocation: { kind: 'direct' }, cancellation: { parameter: 'signal' },
  parameters: [{name:'sessionId', wire:'sessionId', source:'json',
    codec:textCodec('SessionId', value => catalogText(value) && value.length > 0 && value.length <= 512)}],
  result: textCodec('SkillCatalog', value => value && Array.isArray(value.skills) && value.skills.every(catalogRow)),
}
const catalogRemote = { package: catalogPackage, descriptors: [catalogDescriptor] }
module.exports = { catalogNamespace, catalogRemote, catalogDescriptor }
