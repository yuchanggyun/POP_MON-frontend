// GET /api/sl-credit/simulate?custSeq=&currSeq=&bizUnit=&amt=&stdDate= — 체크 SP EXEC (READ-ONLY)
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { simulateOrder } from '../../../lib/slCredit.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  const custSeq = Number(req.query.custSeq);
  const currSeq = Number(req.query.currSeq);
  const bizUnit = Number(req.query.bizUnit);
  const amt = Number(req.query.amt);
  if (!Number.isInteger(custSeq) || custSeq <= 0 || !Number.isInteger(currSeq) || currSeq < 0) {
    return res.status(400).json({ ok: false, error: 'custSeq/currSeq 필요', code: 'PARAM' });
  }
  if (!Number.isInteger(bizUnit) || bizUnit <= 0) {
    return res.status(400).json({ ok: false, error: '사업부문(bizUnit) 필수 — 저장 컨텍스트와 동일 조건', code: 'PARAM' });
  }
  if (!Number.isFinite(amt) || amt < 0) {
    return res.status(400).json({ ok: false, error: '금액(amt)은 0 이상 숫자', code: 'PARAM' });
  }
  try {
    const pool = await getPool();
    const { isOverCredit, procType } = await simulateOrder(pool, { custSeq, currSeq, bizUnit, amt, stdDate: String(req.query.stdDate ?? '') });
    return res.status(200).json({ ok: true, data: { isOverCredit, procType } });
  } catch (e: any) {
    console.error('[sl-credit/simulate]', e);
    return res.status(500).json({ ok: false, error: '시뮬레이션 실패', code: 'DB' });
  }
}
