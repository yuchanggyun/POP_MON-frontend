import { requireSession } from '../../../lib/erp/reqSession.mjs';
import { getScreenSql } from '../../../lib/erp/screenSql.mjs';

export default async function handler(req, res) {
  const s = requireSession(req);
  if (!s) return res.status(401).json({ error: 'no session' });
  const pgmSeq = Number(req.query.pgmSeq);
  if (!Number.isInteger(pgmSeq) || pgmSeq <= 0) return res.status(400).json({ error: 'invalid pgmSeq' });
  try {
    const data = await getScreenSql(pgmSeq);
    res.status(200).json({ pgmSeq, ...data });
  } catch (e) {
    console.error('screen-sql error:', e.message);
    res.status(500).json({ error: 'SQL 조회 실패' });
  }
}
