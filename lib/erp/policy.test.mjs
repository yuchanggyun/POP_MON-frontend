import { test } from 'node:test';
import assert from 'node:assert';
import { validateNewPassword } from './policy.mjs';

test('최소길이 미달', () => {
  assert.equal(validateNewPassword('ab', { pwdMinLen: 8, pwdMixed: '0' }).reason, 'MIN_LEN');
});
test('PwdMixed=0 → 혼합 무요구', () => {
  assert.equal(validateNewPassword('abcdefgh', { pwdMinLen: 8, pwdMixed: '0' }).ok, true);
});
test('PwdMixed=1111 → 4종 미충족 시 MIXED (특수/대문자 없음)', () => {
  assert.equal(validateNewPassword('abcd1234', { pwdMinLen: 8, pwdMixed: '1111' }).reason, 'MIXED');
});
test('PwdMixed=1111 → 4종 모두 충족 시 ok', () => {
  assert.equal(validateNewPassword('Abcd123!', { pwdMinLen: 8, pwdMixed: '1111' }).ok, true);
});
test('널 비번 안전(throw 아님)', () => {
  assert.equal(validateNewPassword(null, { pwdMinLen: 8, pwdMixed: '1111' }).reason, 'MIN_LEN');
});
