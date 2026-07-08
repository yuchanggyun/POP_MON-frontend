import { buildClearCookie } from '../../../../lib/erp/session.mjs';
export default function handler(req, res) {
  res.setHeader('Set-Cookie', buildClearCookie());
  res.status(200).json({ ok: true });
}
