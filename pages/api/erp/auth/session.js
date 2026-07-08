import { verifySession, SESSION_COOKIE } from '../../../../lib/erp/session.mjs';
function readCookie(req, name) {
  const raw = req.headers.cookie || '';
  const m = raw.split(';').map((s) => s.trim()).find((s) => s.startsWith(name + '='));
  return m ? m.slice(name.length + 1) : null;
}
export default function handler(req, res) {
  const payload = verifySession(readCookie(req, SESSION_COOKIE));
  if (!payload) return res.status(401).json({ error: 'no session' });
  res.status(200).json({ user: payload });
}
