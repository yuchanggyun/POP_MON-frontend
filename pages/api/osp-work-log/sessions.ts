import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getSessionsDetail } from '../../../lib/ospWorkLog.mjs';
// @ts-ignore
import { requireSession } from '../../../lib/erp/reqSession.mjs';
// @ts-ignore
import { resolveScope } from '../../../lib/erp/ospScope.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const scope = resolveScope(requireSession(req));
  if (!scope.authed) { res.status(401).json({ ok: false, error: '로그인이 필요합니다' }); return; }
  try {
    const companySeq = Number(req.query.companySeq || 1);
    const planNo = String(req.query.planNo || '');
    const proc = Number(req.query.proc || 0);
    if (!planNo || !proc) { res.status(400).json({ ok: false, error: 'planNo, proc 필요' }); return; }
    const rows = await getSessionsDetail({ companySeq, planNo, proc, custSeq: scope.scoped ? scope.custSeq : null });
    res.status(200).json({ ok: true, data: { rows } });
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || 'error' });
  }
}
