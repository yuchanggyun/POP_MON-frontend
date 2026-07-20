import { requireSession } from '../../../lib/erp/reqSession.mjs';
import { getSpSource, isValidSpName } from '../../../lib/erp/spSource.mjs';

export default async function handler(req, res) {
  const s = requireSession(req);
  if (!s) return res.status(401).json({ error: 'no session' });
  const name = req.query.name;
  if (typeof name !== 'string' || !isValidSpName(name)) return res.status(400).json({ error: 'invalid name' });
  try {
    const sp = await getSpSource(name);
    if (!sp) return res.status(404).json({ error: 'not found' });
    res.status(200).json(sp);
  } catch (e) {
    console.error('sp-source error:', e.message);
    res.status(500).json({ error: 'SP 소스 조회 실패' });
  }
}
