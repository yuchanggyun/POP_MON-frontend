// 실행: cd frontend && node --test lib/erp/spSource.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import { isValidSpName } from './spSource.mjs';

test('정상 SP명 허용', () => {
  assert.equal(isValidSpName('EVDM_SHRWelfareSave'), true);
  assert.equal(isValidSpName('_SCOMConfirm'), true);
  assert.equal(isValidSpName('a'), true);
});

test('빈문자열/비문자열 거부', () => {
  assert.equal(isValidSpName(''), false);
  assert.equal(isValidSpName(null), false);
  assert.equal(isValidSpName(undefined), false);
  assert.equal(isValidSpName(123), false);
});

test('인젝션 문자 거부(공백/따옴표/세미콜론/괄호/하이픈)', () => {
  assert.equal(isValidSpName('a b'), false);
  assert.equal(isValidSpName("a'b"), false);
  assert.equal(isValidSpName('a;drop'), false);
  assert.equal(isValidSpName('a(b)'), false);
  assert.equal(isValidSpName('a-b'), false);
  assert.equal(isValidSpName('dbo.x'), false);
});

test('128자 초과 거부', () => {
  assert.equal(isValidSpName('a'.repeat(128)), true);
  assert.equal(isValidSpName('a'.repeat(129)), false);
});
