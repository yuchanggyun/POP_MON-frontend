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

test('영구정지(LoginStatus=3, 레거시 값)', () => {
  const r = evaluateLogin({ user: { ...base, loginStatus: 3 }, inputHash: 'HASH_OK', policy, now: new Date('2026-07-08') });
  assert.equal(r.ok, false); assert.equal(r.reason, 'SUSPENDED');
});

// R-01: 운영 _TCAUser의 실제 '영구중지' 코드는 18004(실측 817건). LoginStatus=3 계정은 0건이므로
// 3만 검사하던 기존 구현은 정지 계정을 단 한 건도 막지 못했다. 원 SP `_SCAGetLogin:160` 계약과 일치시킨다.
test('영구정지(LoginStatus=18004, 운영 실코드) — 반드시 차단', () => {
  const r = evaluateLogin({ user: { ...base, loginStatus: 18004 }, inputHash: 'HASH_OK', policy, now: new Date('2026-07-08') });
  assert.equal(r.ok, false); assert.equal(r.reason, 'SUSPENDED');
});

test('정상 코드(18001 영구사용 / 18003 암호변경요청 / 0)는 정지가 아니다', () => {
  for (const s of [0, 18001, 18002, 18003]) {
    const r = evaluateLogin({ user: { ...base, loginStatus: s }, inputHash: 'HASH_OK', policy, now: new Date('2026-07-08') });
    assert.equal(r.ok, true, `loginStatus=${s} 는 로그인 가능해야 한다`);
  }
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
