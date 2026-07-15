// GET /api/bom-hub-prep/pending?bizUnit=1&specSeq=2002055&page=1&pageSize=100 — 구매 미조치 목록. READ-ONLY.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryPrepPending } from '../../../lib/specPrep.mjs';

type Ok = { ok: true; data: { rows: any[]; total: number; page: number; pageSize: number } };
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
  const page = toInt(req.query.page) || 1;
  const pageSize = toInt(req.query.pageSize) || 100;
  try {
    const pool = await getPool();
    const out = await queryPrepPending(pool, { companySeq: 1, bizUnit, specSeq, page, pageSize });
    return res.status(200).json({ ok: true, data: out });
  } catch (e: any) {
    console.error('[bom-hub-prep/pending]', e);
    return res.status(500).json({ ok: false, error: 'DB 조회 실패', code: 'DB_ERROR' });
  }
}
