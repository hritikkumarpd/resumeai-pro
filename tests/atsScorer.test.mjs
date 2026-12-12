import test from 'node:test'
import assert from 'node:assert/strict'
import { auditResumeATS } from '../src/lib/atsScorer.js'

test('empty resume earns zero points', () => assert.equal(auditResumeATS({}).score, 0))
test('alphabetic phone is rejected', () => assert.equal(auditResumeATS({ personal: { phone: 'abcdefghij' } }).checks.find(c => c.id === 'phone').passed, false))
test('duplicate skills do not inflate score', () => assert.equal(auditResumeATS({ skills: Array(10).fill('Python') }).checks.find(c => c.id === 'skills').points, 0))
test('score matches sum of checks', () => {
  const audit = auditResumeATS({ personal: { name: 'Test Candidate', email: 'test@example.com' } })
  assert.equal(audit.score, audit.checks.reduce((sum, check) => sum + check.points, 0))
})
