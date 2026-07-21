// GET /api/sl-credit/list?stdDate=YYYYMMDD — 여신 현황 목록 (READ-ONLY)
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { getCreditList } from '../../../lib/slCredit.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  try {
    const pool = await getPool();
    const data = await getCreditList(pool, { stdDate: String(req.query.stdDate ?? '') });
    return res.status(200).json({ ok: true, data });
  } catch (e: any) {
    console.error('[sl-credit/list]', e);
    return res.status(500).json({ ok: false, error: '여신 목록 조회 실패', code: 'DB' });
  }
}
