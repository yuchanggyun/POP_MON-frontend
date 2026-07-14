import { verifySession, SESSION_COOKIE } from './session.mjs';
export function requireSession(req) {
  const raw = req.headers.cookie || '';
  const c = raw.split(';').map((s) => s.trim()).find((s) => s.startsWith(SESSION_COOKIE + '='));
  return c ? verifySession(c.slice(SESSION_COOKIE.length + 1)) : null;
}

export function requireSessionOrRedirect(req, destination = '/erp/login') {
  const sess = requireSession(req);
  if (!sess) return { redirect: { destination, permanent: false } };
  return { props: {} };
}
