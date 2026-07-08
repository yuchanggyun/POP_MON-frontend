// GET /api/bom-hub-buyreq/order-info?bizUnit=&specSeq=&inOutCheckYN=0|1 — 제품/수주정보(SS1) 목록. READ-ONLY.
// 원본: EVDM_SPDSpecOrderInfoQuery_WEB (화면 FrmPDGroupStructureBuyReq_evdm, PgmSeq=2003497).
// 주의(probe §1.2): 이 SP는 POStatus를 받지 않는다 — poStatus 쿼리파라미터는 읽지도 전달하지도 않는다.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryOrderInfo } from '../../../lib/bomHubBuyReq.mjs';

type Ok = { ok: true; data: { rows: any[] } };
type Err = { ok: false; error: string; code: string };

function toInt(v: unknown): number | null {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse<Ok | Err>) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  }
  const bizUnit = toInt(req.query.bizUnit);
  const specSeq = toInt(req.query.specSeq);
  if (!bizUnit || !specSeq) {
    return res.status(400).json({ ok: false, error: 'bizUnit/specSeq 필수(양의 정수)', code: 'BAD_PARAM' });
  }
  const inOutCheckYN = String(req.query.inOutCheckYN ?? '1') === '1';
  try {
    const pool = await getPool();
    const rows = await queryOrderInfo(pool, { bizUnit, specSeq, inOutCheckYN });
    return res.status(200).json({ ok: true, data: { rows } });
  } catch (e: any) {
    console.error('[bom-hub-buyreq/order-info]', e);
    return res.status(500).json({ ok: false, error: 'DB 조회 실패', code: 'DB_ERROR' });
  }
}
