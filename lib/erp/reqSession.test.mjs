// 실행: cd frontend && node --test lib/erp/reqSession.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
process.env.ERP_SESSION_SECRET = 'test-secret-key';
const { signSession, SESSION_COOKIE } = await import('./session.mjs');
const { requireSessionOrRedirect } = await import('./reqSession.mjs');

const req = (cookie) => ({ headers: cookie ? { cookie } : {} });

test('쿠키 없음 → /erp/login 리다이렉트', () => {
  assert.deepEqual(
    requireSessionOrRedirect(req(null)),
    { redirect: { destination: '/erp/login', permanent: false } }
  );
});

test('유효 세션 쿠키 → props', () => {
  const tok = signSession({ userSeq: 603, companySeq: 1 });
  assert.deepEqual(
    requireSessionOrRedirect(req(`${SESSION_COOKIE}=${tok}`)),
    { props: {} }
  );
});

test('위조 서명 쿠키 → 리다이렉트', () => {
  const tok = signSession({ userSeq: 1 });
  const tampered = tok.slice(0, -2) + (tok.slice(-2) === 'AA' ? 'BB' : 'AA');
  assert.deepEqual(
    requireSessionOrRedirect(req(`${SESSION_COOKIE}=${tampered}`)),
    { redirect: { destination: '/erp/login', permanent: false } }
  );
});

test('커스텀 destination 반영', () => {
  const out = requireSessionOrRedirect(req(null), '/erp/login?next=/erp');
  assert.equal(out.redirect.destination, '/erp/login?next=/erp');
});
