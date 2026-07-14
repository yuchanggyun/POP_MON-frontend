// GET /api/bom-hub-mrp-sim/history — 시뮬 이력 목록(요약, ResultJson 제외). 조회전용(게이트 무관).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../../lib/db.mjs';
// @ts-ignore
import { listSimLogs } from '../../../../lib/mrpSimLog.mjs';

// 음수/비수치 → 0(전체). limit만 비수치·범위밖이면 기본 50.
function toIntOrZero(v: unknown): number {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : 0;
}
function toLimit(v: unknown): number {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : 50;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  const { bizUnit, specSeq, limit } = req.query;
  const filter = {
    bizUnit: toIntOrZero(bizUnit),
    specSeq: toIntOrZero(specSeq),
    limit: toLimit(limit),
  };
  try {
    const pool = await getPool();
    const rows = await listSimLogs(pool, filter);
    return res.status(200).json({ ok: true, data: { rows } });
  } catch (e: any) {
    console.error('[bom-hub-mrp-sim/history]', e);
    return res.status(500).json({ ok: false, error: '이력 조회 실패', code: 'DB_ERROR' });
  }
}
