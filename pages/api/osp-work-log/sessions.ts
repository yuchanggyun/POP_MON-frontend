import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getSessions } from '../../../lib/ospWorkLog.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const companySeq = Number(req.query.companySeq || 1);
    const planNo = String(req.query.planNo || '');
    const proc = Number(req.query.proc || 0);
    if (!planNo || !proc) { res.status(400).json({ ok: false, error: 'planNo, proc 필요' }); return; }
    const rows = await getSessions({ companySeq, planNo, proc });
    res.status(200).json({ ok: true, data: { rows } });
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || 'error' });
  }
}
