// GET /api/bom-hub-prep/unit-detail?bizUnit=1&specSeq=2002055&orderInfoSeq=1486 — 호기 1대의 관리그룹 격자. READ-ONLY.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryPrepUnitDetail } from '../../../lib/specPrep.mjs';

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
  const orderInfoSeq = toInt(req.query.orderInfoSeq);
  if (!bizUnit || !specSeq || !orderInfoSeq) {
    return res.status(400).json({ ok: false, error: 'bizUnit/specSeq/orderInfoSeq 필수(양의 정수)', code: 'BAD_PARAM' });
  }
  try {
    const pool = await getPool();
    const rows = await queryPrepUnitDetail(pool, { companySeq: 1, bizUnit, specSeq, orderInfoSeq });
    return res.status(200).json({ ok: true, data: { rows } });
  } catch (e: any) {
    console.error('[bom-hub-prep/unit-detail]', e);
    return res.status(500).json({ ok: false, error: 'DB 조회 실패', code: 'DB_ERROR' });
  }
}
