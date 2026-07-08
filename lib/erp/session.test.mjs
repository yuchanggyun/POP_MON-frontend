// 실행: cd frontend && node --test lib/erp/session.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
process.env.ERP_SESSION_SECRET = 'test-secret-key';
const { signSession, verifySession } = await import('./session.mjs');

test('sign→verify 왕복', () => {
  const p = { userSeq: 10, empSeq: 20, companySeq: 1, userName: '홍길동' };
  const tok = signSession(p);
  const out = verifySession(tok);
  assert.equal(out.userSeq, 10);
  assert.equal(out.userName, '홍길동');
});

test('변조 토큰 거부', () => {
  const tok = signSession({ userSeq: 1 });
  const tampered = tok.slice(0, -2) + (tok.slice(-2) === 'AA' ? 'BB' : 'AA');
  assert.equal(verifySession(tampered), null);
});

test('만료 토큰 거부', () => {
  const tok = signSession({ userSeq: 1, exp: Date.now() - 1000 });
  assert.equal(verifySession(tok), null);
});
