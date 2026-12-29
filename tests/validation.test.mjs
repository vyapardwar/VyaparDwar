import assert from 'node:assert/strict'
import test from 'node:test'
import { indianMobile, validateProfile, validatePassword } from '../src/validation.mjs'
test('Indian mobiles are normalised and invalid numbers rejected', () => {
  for (const n of ['+91 98765 43210', '9876543210', '09876543210', '919876543210'])
    assert.equal(indianMobile(n), '+919876543210')
  for (const n of ['1234567890', '987abc1234', '+9198765432105', '+1 9876543210', ''])
    assert.equal(indianMobile(n), '')
})
test('Profiles exclude password and account privileges', () => {
  const form = { name: ' Sam ', phone: '7891234560', admin: true, password: 'private' }
  assert.deepEqual(validateProfile(form), { name: 'Sam', phone: '+917891234560' })
  assert.throws(() => validateProfile({ ...form, name: ' ' }))
})
test('Password length and confirmation', () => {
  validatePassword('a really long phrase', 'a really long phrase')
  assert.throws(() => validatePassword('abcd', 'abcd'))
  assert.throws(() => validatePassword('0123456789', '0123456780'))
  assert.throws(() => validatePassword(' '.repeat(10), ' '.repeat(10)))
})
