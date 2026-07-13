import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getActiveSessions, aggregateActive } from '../../../lib/ospWorkLog.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const companySeq = Number(req.query.companySeq || 1);
    const rows = await getActiveSessions(companySeq);
    res.status(200).json({ ok: true, data: { rows, byCell: aggregateActive(rows) } });
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || 'error' });
  }
}
