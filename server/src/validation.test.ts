import assert from 'node:assert/strict'
import test from 'node:test'
import {
  normalizeName,
  validateAttendee,
  validateEventFields,
  validateEventPatch,
  ValidationError,
} from './validation.js'

test('normalizes attendee names for case and whitespace-insensitive matching', () => {
  assert.equal(normalizeName('  Ada   LOVELACE '), 'ada lovelace')
  assert.equal(normalizeName('Ａｄａ'), 'ada')
})

test('requires a valid event name and calendar date', () => {
  assert.deepEqual(
    validateEventFields({ name: 'Community night', date: '2027-06-12' }),
    { name: 'Community night', date: '2027-06-12', location: '', notes: '' },
  )
  assert.throws(
    () => validateEventFields({ name: 'Community night', date: '2027-02-30' }),
    ValidationError,
  )
})

test('validates attendee names and rejects empty event patches', () => {
  assert.deepEqual(validateAttendee({ firstName: ' Ada ', lastName: 'Lovelace' }), {
    firstName: 'Ada',
    lastName: 'Lovelace',
    normalizedFirstName: 'ada',
    normalizedLastName: 'lovelace',
  })
  assert.throws(() => validateAttendee({ firstName: '', lastName: 'Lovelace' }), ValidationError)
  assert.throws(() => validateEventPatch({}), ValidationError)
})
