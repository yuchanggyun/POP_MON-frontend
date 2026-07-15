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
import { getCompletedPlanProcs, getWorkOrderNos } from '../../../lib/ospCompletion.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const scope = resolveScope(requireSession(req));
  if (!scope.authed) { res.status(401).json({ ok: false, error: '로그인이 필요합니다' }); return; }
  try {
    const companySeq = Number(req.query.companySeq || 1);
    const pool = await getPool();
    const data = await queryMatrix(pool, { companySeq, factUnit: 0, includeFossil: false });
    const stats = await getWorklistStats(companySeq, scope.scoped ? scope.custSeq : null);
    // 스펙 §7: 완료조회(대형 SFC 쿼리) 실패 시 잠금 없이 진행(오탐/장애 잠금이 현장을 막는 게 더 큰 리스크).
    let completed: Set<string>;
    try { completed = await getCompletedPlanProcs(pool, companySeq); }
    catch (ce: any) { console.warn('완료조회 실패 — 잠금 없이 진행:', ce?.message); completed = new Set(); }
    let woByKey: Record<string, string> = {};
    try { woByKey = await getWorkOrderNos(pool, companySeq); }
    catch (we: any) { console.warn('작업지시조회 실패 — 미표기:', we?.message); }
    const rows = flattenWorklist(data.cells || [], statsToMap(stats), scope, completed, woByKey);
    res.status(200).json({ ok: true, data: { rows } });
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || 'error' });
  }
}
