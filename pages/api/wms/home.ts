// GET /api/wms/home — 홈 요약(homeSummary) + 본인 당일 기록(myToday) 조회 전용.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { requireSession } from '../../../lib/erp/reqSession.mjs';
// @ts-ignore
import { homeSummary, myToday } from '../../../lib/wmsQuery.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  const sess = requireSession(req);
  if (!sess) return res.status(401).json({ ok: false, error: '로그인 필요', code: 'NO_SESSION' });
  try {
    const pool = await getPool();
    const [summary, todayRows] = await Promise.all([
      homeSummary(pool, sess.userSeq),
      myToday(pool, sess.userSeq),
    ]);
    return res.status(200).json({ ok: true, data: { summary, myToday: todayRows } });
  } catch (e) {
    console.error('[wms/home]', e);
    return res.status(500).json({ ok: false, error: '조회 실패', code: 'DB_ERROR' });
  }
}
