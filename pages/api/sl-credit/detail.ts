// GET /api/sl-credit/detail?custSeq=&currSeq=&bizUnit=&stdDate= — 사용액 5요소 분해 (READ-ONLY)
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { getCreditDetail } from '../../../lib/slCredit.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  const custSeq = Number(req.query.custSeq);
  const currSeq = Number(req.query.currSeq);
  if (!Number.isInteger(custSeq) || custSeq <= 0 || !Number.isInteger(currSeq) || currSeq < 0) {
    return res.status(400).json({ ok: false, error: 'custSeq/currSeq 필요', code: 'PARAM' });
  }
  try {
    const pool = await getPool();
    const data = await getCreditDetail(pool, {
      custSeq, currSeq,
      bizUnit: Number(req.query.bizUnit) || 0,
      stdDate: String(req.query.stdDate ?? ''),
    });
    if (!data.header) return res.status(404).json({ ok: false, error: '여신한도 미등록 거래처', code: 'NOTFOUND' });
    return res.status(200).json({ ok: true, data });
  } catch (e: any) {
    console.error('[sl-credit/detail]', e);
    return res.status(500).json({ ok: false, error: '여신 상세 조회 실패', code: 'DB' });
  }
}
