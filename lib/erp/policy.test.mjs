import { test } from 'node:test';
import assert from 'node:assert';
import { validateNewPassword } from './policy.mjs';

test('최소길이 미달', () => {
  const r = validateNewPassword('ab', { pwdMinLen: 8, pwdMixed: '0' });
  assert.equal(r.ok, false); assert.equal(r.reason, 'MIN_LEN');
});
test('문자혼합 필요(영문+숫자)', () => {
  const r = validateNewPassword('abcdefgh', { pwdMinLen: 8, pwdMixed: '1' });
  assert.equal(r.ok, false); assert.equal(r.reason, 'MIXED');
});
test('정상', () => {
  const r = validateNewPassword('abcd1234', { pwdMinLen: 8, pwdMixed: '1' });
  assert.equal(r.ok, true);
});
