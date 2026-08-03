// GET /api/bom-hub-mgmt/order-info?bizUnit=&specSeq=&dvStatus=&inOutCheckYN=0|1 — SS1 수주정보(+_lock). READ-ONLY.
// 원본: EVDM_SPDSpecOrderInfoQuery (웹 사본 EVDM_SPDSpecOrderInfoQuery_WEB 재사용).
// ⚠ InOutCheckYN 은 T1 manifest 확정 4번째 필드 — 미지정 시 lib 기본값 '0'(전체, 화면 체크박스 없음).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryOrderInfo } from '../../../lib/bomHubMgmt.mjs';
import { assertGet, noStore, sendError } from './_shared';

function toInt(v: unknown): number | null {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!assertGet(req, res)) return;
  noStore(res);
  try {
    const bizUnit = toInt(req.query.bizUnit);
    const specSeq = toInt(req.query.specSeq);
    if (!bizUnit || !specSeq) {
      return res.status(400).json({ ok: false, code: 'BAD_PARAM', error: 'bizUnit/specSeq 필요(양의 정수)' });
    }
    const dvStatus = String(req.query.dvStatus ?? '');
    const rawFlag = req.query.inOutCheckYN;
    const inOutCheckYN = rawFlag === undefined ? undefined : (String(rawFlag) === '1' ? '1' : '0');
    const t0 = Date.now();
    const rows = await queryOrderInfo(await getPool(), {
      bizUnit, specSeq, dvStatus, ...(inOutCheckYN !== undefined ? { inOutCheckYN } : {}),
    });
    return res.json({ ok: true, data: { rows }, meta: { elapsedMs: Date.now() - t0, rowCount: rows.length } });
  } catch (e) { return sendError(res, e); }
}
