import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — .mjs 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore — .mjs 모듈
import { queryTargets } from '../../../lib/slPartsAuto.mjs';

type Ok = { ok: true; data: { rows: any[] }; meta: { elapsedMs: number; rowCount: number } };
type Err = { ok: false; error: string; code: string };

const MAX_MONTHS = 36;

function toInt(v: unknown, dflt: number): number | null {
  if (v === undefined || v === '') return dflt;
  const n = Number(v);
  return Number.isInteger(n) ? n : null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse<Ok | Err>) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'GET만 허용합니다', code: 'METHOD' });
  }

  const months = toInt(req.query.months, 12);
  if (months === null || months < 1 || months > MAX_MONTHS) {
    return res.status(400).json({
      ok: false, error: `months는 1~${MAX_MONTHS} 정수여야 합니다`, code: 'BAD_PARAM',
    });
  }

  const t0 = Date.now();
  try {
    const pool = await getPool();
    const rows = await queryTargets(pool, { months });
    return res.status(200).json({
      ok: true, data: { rows },
      meta: { elapsedMs: Date.now() - t0, rowCount: rows.length },
    });
  } catch (e: any) {
    console.error('[sl-parts-auto/targets]', e);
    return res.status(500).json({ ok: false, error: '조회 중 오류가 발생했습니다', code: 'DB_ERROR' });
  }
}
