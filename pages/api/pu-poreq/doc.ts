// GET /api/pu-poreq/doc?poReqSeq= — 구매요청(1125) 단건 조회(헤더+라인). READ-ONLY.
// 원본: _SPUORDPOReqQuery(헤더) + _SPUORDPOReqItemQuery(라인) (화면 FrmPUORDPOReq, PgmSeq=1125).
// probe §3: 1125 조회는 POReqSeq 단건 상세로딩 — 표준 목록 SP 없음, list 대신 doc(단건)로 계약.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryPoReqDoc } from '../../../lib/puPoReq.mjs';

type Ok = { ok: true; data: { header: any; items: any[] } };
type Err = { ok: false; error: string; code: string };

function toInt(v: unknown): number | null {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse<Ok | Err>) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  }
  const poReqSeq = toInt(req.query.poReqSeq);
  if (!poReqSeq) {
    return res.status(400).json({ ok: false, error: 'poReqSeq 필수(양의 정수)', code: 'BAD_PARAM' });
  }
  try {
    const pool = await getPool();
    const doc = await queryPoReqDoc(pool, { poReqSeq });
    return res.status(200).json({ ok: true, data: doc });
  } catch (e: any) {
    console.error('[pu-poreq/doc]', e);
    return res.status(500).json({ ok: false, error: '구매요청 조회 실패', code: 'DB_ERROR' });
  }
}
