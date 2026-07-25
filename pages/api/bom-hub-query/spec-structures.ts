// GET /api/bom-hub-query/spec-structures — 사양구조 마스터(사업부문+차종). READ-ONLY.
// 원본: Evdm_SPDSpecMQuery_WEB. 사업부(division) 무관 공용 조회 — bom-hub/spec-structures.ts와 동일(경로만 다름).
// 코드성 데이터 — 60초 모듈 캐시.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { querySpecStructures } from '../../../lib/bomHub.mjs';

type Ok = { ok: true; data: { rows: any[] }; meta: { cachedAt: string } };
type Err = { ok: false; error: string; code: string };

const TTL_MS = 60_000;
let cache: { rows: any[]; at: number } | null = null;

export default async function handler(req: NextApiRequest, res: NextApiResponse<Ok | Err>) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  }
  try {
    if (!cache || Date.now() - cache.at > TTL_MS) {
      const pool = await getPool();
      cache = { rows: await querySpecStructures(pool), at: Date.now() };
    }
    return res.status(200).json({
      ok: true, data: { rows: cache.rows },
      meta: { cachedAt: new Date(cache.at).toISOString() },
    });
  } catch (e: any) {
    console.error('[bom-hub-query/spec-structures]', e);
    return res.status(500).json({ ok: false, error: 'DB 조회 실패', code: 'DB_ERROR' });
  }
}
