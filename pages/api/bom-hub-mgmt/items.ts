// GET /api/bom-hub-mgmt/items?bizUnit=&specSeq=&orderInfoSeq=&modelSeq=&serialNo=&prodPlanSeq=&prodPlanNo=
// SS2 공정품번 그리드(+_lock). READ-ONLY.
// 원본: EVDM_SPDSpecOrderInfoItemQuery_WEB(T2 신규 배포 — 원본은 조회 시 실테이블 DELETE+INSERT 하는
// materialize-on-read라 등재 불가. 웹 사본은 그 블록을 제거한 조회 전용판, 동등성 게이트 PASS).
// ⚠ SP의 WHERE는 `A.OrderInfoSeq = @OrderInfoSeq`(0 우회 없음) — orderInfoSeq 필수.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryItems } from '../../../lib/bomHubMgmt.mjs';
import { assertGet, noStore, sendError } from './_shared';

function toInt(v: unknown): number | null {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n > 0 ? n : null;
}
function toIntOr0(v: unknown): number {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n >= 0 ? n : 0;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!assertGet(req, res)) return;
  noStore(res);
  try {
    const bizUnit = toInt(req.query.bizUnit);
    const specSeq = toInt(req.query.specSeq);
    const orderInfoSeq = toInt(req.query.orderInfoSeq);
    if (!bizUnit || !specSeq || !orderInfoSeq) {
      return res.status(400).json({ ok: false, code: 'BAD_PARAM', error: 'bizUnit/specSeq/orderInfoSeq 필요(양의 정수)' });
    }
    const modelSeq = toIntOr0(req.query.modelSeq);
    const serialNo = String(req.query.serialNo ?? '');
    const prodPlanSeq = toIntOr0(req.query.prodPlanSeq);
    const prodPlanNo = String(req.query.prodPlanNo ?? '');
    const t0 = Date.now();
    const rows = await queryItems(await getPool(), {
      bizUnit, specSeq, orderInfoSeq, modelSeq, serialNo, prodPlanSeq, prodPlanNo,
    });
    return res.json({ ok: true, data: { rows }, meta: { elapsedMs: Date.now() - t0, rowCount: rows.length } });
  } catch (e) { return sendError(res, e); }
}
