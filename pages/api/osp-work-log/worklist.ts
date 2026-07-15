import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryMatrix } from '../../../lib/breakerInventory.mjs';
// @ts-ignore
import { requireSession } from '../../../lib/erp/reqSession.mjs';
// @ts-ignore
import { resolveScope } from '../../../lib/erp/ospScope.mjs';
// @ts-ignore
import { flattenWorklist, statsToMap } from '../../../lib/ospWorklist.mjs';
// @ts-ignore
import { getWorklistStats } from '../../../lib/ospWorkLog.mjs';
// @ts-ignore
import { getCompletedPlanProcs } from '../../../lib/ospCompletion.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const scope = resolveScope(requireSession(req));
  if (!scope.authed) { res.status(401).json({ ok: false, error: '로그인이 필요합니다' }); return; }
  try {
    const companySeq = Number(req.query.companySeq || 1);
    const pool = await getPool();
    const data = await queryMatrix(pool, { companySeq, factUnit: 0, includeFossil: false });
    const stats = await getWorklistStats(companySeq, scope.scoped ? scope.custSeq : null);
    const completed = await getCompletedPlanProcs(pool, companySeq);
    const rows = flattenWorklist(data.cells || [], statsToMap(stats), scope, completed);
    res.status(200).json({ ok: true, data: { rows } });
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || 'error' });
  }
}
