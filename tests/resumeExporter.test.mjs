import test from 'node:test'
import assert from 'node:assert/strict'
import { validateResumeBackup, parseResumeFromJsonFile } from '../src/lib/resumeExporter.js'

const base = { personal: { name: 'Test Candidate' }, summary: '', skills: ['Python'], experience: [{ id: 1, company: 'Example', bullets: ['Built a test'] }], certifications: [{ id: 2, name: 'Test certificate', year: '2026' }], education: [], projects: [] }
test('accepts exported and legacy resume shapes', () => {
  assert.equal(validateResumeBackup(base).data, base)
  assert.equal(validateResumeBackup({ data: base, resumeTitle: 'Draft', appearance: { font: 'Arial' } }).font, 'Arial')
})
test('rejects null and malformed personal fields', () => {
  for (const value of [null, [], { personal: null }, { personal: { name: {} } }]) assert.throws(() => validateResumeBackup(value))
})
test('rejects invalid nested sections before rendering', () => {
  for (const patch of [{ skills: [4] }, { experience: [null] }, { experience: [{ id: 1, bullets: 'text' }] }, { projects: [{ id: 1, name: {} }] }, { certifications: ['not an object'] }, { skillCategories: { Python: 42 } }]) {
    assert.throws(() => validateResumeBackup({ ...base, ...patch }))
  }
})
test('rejects duplicate IDs', () => {
  assert.throws(() => validateResumeBackup({ ...base, projects: [{ id: 1 }, { id: '1' }] }))
})
test('rejects oversized files before allocating a FileReader', async () => {
  await assert.rejects(parseResumeFromJsonFile({ size: 6 * 1024 * 1024 }), /5 MB/)
})
