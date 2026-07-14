import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getActiveSessions, aggregateActive } from '../../../lib/ospWorkLog.mjs';
// @ts-ignore
import { requireSession } from '../../../lib/erp/reqSession.mjs';
// @ts-ignore
import { resolveScope } from '../../../lib/erp/ospScope.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const scope = resolveScope(requireSession(req)); // 무세션 → authed:false → 필터 없음(벽면 모니터=전체)
    const companySeq = Number(req.query.companySeq || 1);
    const custSeq = scope.scoped ? scope.custSeq : null;
    const rows = await getActiveSessions(companySeq, custSeq);
    res.status(200).json({ ok: true, data: { rows, byCell: aggregateActive(rows) } });
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || 'error' });
  }
}
