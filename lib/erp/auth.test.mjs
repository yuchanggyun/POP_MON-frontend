import { test } from 'node:test';
import assert from 'node:assert';
import { evaluateLogin, sessionPayloadFromUser } from './auth.mjs';

const base = { userSeq: 1, loginStatus: 0, loginFailCnt: 0, loginFailFirstTime: null, loginPwd: 'HASH_OK', userlimitDate: '' };
const policy = { maxLoginFailCnt: 5, maxLoginFailToMin: 30 };

test('정상 로그인', () => {
  const r = evaluateLogin({ user: base, inputHash: 'HASH_OK', policy, now: new Date('2026-07-08') });
  assert.equal(r.ok, true);
});

test('비번 불일치', () => {
  const r = evaluateLogin({ user: base, inputHash: 'WRONG', policy, now: new Date('2026-07-08') });
  assert.equal(r.ok, false); assert.equal(r.reason, 'BAD_PASSWORD');
});

test('영구정지(LoginStatus=3)', () => {
  const r = evaluateLogin({ user: { ...base, loginStatus: 3 }, inputHash: 'HASH_OK', policy, now: new Date('2026-07-08') });
  assert.equal(r.ok, false); assert.equal(r.reason, 'SUSPENDED');
});

test('잠금창 내 실패한도 초과', () => {
  const u = { ...base, loginFailCnt: 5, loginFailFirstTime: new Date('2026-07-08T09:50:00') };
  const r = evaluateLogin({ user: u, inputHash: 'HASH_OK', policy, now: new Date('2026-07-08T10:00:00') });
  assert.equal(r.ok, false); assert.equal(r.reason, 'LOCKED');
});

test('사용기한 만료(UserlimitDate 과거)', () => {
  const u = { ...base, userlimitDate: '20260101' };
  const r = evaluateLogin({ user: u, inputHash: 'HASH_OK', policy, now: new Date('2026-07-08') });
  assert.equal(r.ok, false); assert.equal(r.reason, 'EXPIRED');
});

test('sessionPayloadFromUser: 스코핑 필드(userType/custSeq) 포함, 해시 미포함', () => {
  const user = { userSeq: 7, empSeq: 0, companySeq: 1, userName: '신진', userType: 1002, custSeq: 50886 };
  const p = sessionPayloadFromUser(user, 123);
  assert.equal(p.userType, 1002);
  assert.equal(p.custSeq, 50886);
  assert.equal(p.userName, '신진');
  assert.equal(p.exp, 123);
  assert.equal('loginPwd' in p, false);
});
