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
import { deriveCustSeq } from '../../../lib/ospWorklist.mjs';
// @ts-ignore
import { startSession } from '../../../lib/ospWorkLog.mjs';
// @ts-ignore
import { getCompletedPlanProcs } from '../../../lib/ospCompletion.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'POST only' }); return; }
  const scope = resolveScope(requireSession(req));
  if (!scope.authed) { res.status(401).json({ ok: false, error: '로그인이 필요합니다' }); return; }
  try {
    const body = req.body || {};
    const companySeq = Number(body.companySeq || 1);
    const pool = await getPool();
    const data = await queryMatrix(pool, { companySeq, factUnit: 0, includeFossil: false });
    const custSeq = deriveCustSeq(data.cells || [], { wanNo: body.wanNo, proc: body.proc, prodPlanNo: body.planNo });
    if (custSeq == null) { res.status(400).json({ ok: false, error: '대상 작업을 찾을 수 없습니다' }); return; }
    if (scope.scoped && Number(custSeq) !== Number(scope.custSeq)) { res.status(403).json({ ok: false, error: '권한이 없습니다(타 업체)' }); return; }
    // 스펙 §7: 완료조회 실패 시 잠금 없이 진행(시작을 막지 않음).
    let completed: Set<string> = new Set();
    try { completed = await getCompletedPlanProcs(pool, companySeq); }
    catch (ce: any) { console.warn('완료조회 실패 — 시작 잠금 미적용:', ce?.message); }
    if (completed.has(`${body.planNo}|${Number(body.proc)}`)) {
      res.status(409).json({ ok: false, error: '외주 생산실적 완료 — 신규 시작 불가' }); return;
    }
    const result = await startSession({ ...body, custSeq });
    res.status(200).json(result);
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || 'error' });
  }
}
