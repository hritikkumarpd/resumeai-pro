import test from 'node:test'
import assert from 'node:assert/strict'
import { evidenceFromResume, retrieveEvidence, validateRanking, applyRanking } from '../server/lib/tailor.mjs'
const resume = { personal: {email:'private@example.com', photo:'secret'}, summary:'Graduate', skills:['Python','Node.js'], projects:[{name:'API',desc:'Node.js'},{name:'ML',desc:'Python'}], education:[{degree:'B.Tech'}], certifications:[], experience:[{company:'Actual',role:'Intern',bullets:['Testing','Python automation']}] }
test('only career evidence is exposed, not contact fields', () => {
  const facts = evidenceFromResume(resume)
  assert.ok(!JSON.stringify(facts).includes('private@example.com'))
  assert.ok(!JSON.stringify(facts).includes('secret'))
})
test('retrieval prioritizes matching evidence', () => {
  const first = retrieveEvidence('Python developer', evidenceFromResume(resume),1)[0]
  assert.match(first.text,/Python/)
})
test('unknown or duplicate IDs are rejected', () => {
  const facts = evidenceFromResume(resume)
  assert.throws(()=>validateRanking(['skills:99'],facts))
  assert.throws(()=>validateRanking(['skills:0','skills:0'],facts))
})
test('tailoring preserves facts and original resume', () => {
  const result = applyRanking(resume,['skills:1','projects:1','experience:0:bullet:1'])
  assert.deepEqual(result.skills,['Node.js','Python'])
  assert.deepEqual(result.projects,[resume.projects[1],resume.projects[0]])
  assert.deepEqual(result.experience[0].bullets,['Python automation','Testing'])
  assert.deepEqual(result.personal,resume.personal)
  assert.deepEqual(result.education,resume.education)
  assert.equal(result.summary,resume.summary)
  assert.deepEqual(resume.skills,['Python','Node.js'])
  assert.throws(()=>applyRanking(resume,['Kubernetes']))
})
