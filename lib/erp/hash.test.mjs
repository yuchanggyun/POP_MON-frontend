// 실행: cd frontend && node --test lib/erp/hash.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import { hashPassword } from './hash.mjs';
import crypto from 'node:crypto';

test('hashPassword — Task1에서 확정한 변형(SHA-512/UTF-16LE/lower)과 일치', () => {
  const pw = 'test1234';
  // 기대값: 확정 변형으로 로컬 재현 (Step1이 utf16le/lower로 확정된 경우)
  const expected = crypto.createHash('sha512').update(Buffer.from(pw, 'utf16le')).digest('hex');
  assert.equal(hashPassword(pw), expected);
  assert.equal(hashPassword(pw).length, 128);
});

test('hashPassword — 빈 문자열도 결정적', () => {
  assert.equal(hashPassword('').length, 128);
});
