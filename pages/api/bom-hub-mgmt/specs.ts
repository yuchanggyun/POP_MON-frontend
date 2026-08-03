// GET /api/bom-hub-mgmt/specs?bizUnit= — 마스터(사양구조) 목록. READ-ONLY.
// 원본: Evdm_SPDSpecMQuery (웹 사본 Evdm_SPDSpecMQuery_WEB 재사용).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { querySpecs } from '../../../lib/bomHubMgmt.mjs';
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
    if (!bizUnit) {
      return res.status(400).json({ ok: false, code: 'BAD_PARAM', error: 'bizUnit 필요(양의 정수)' });
    }
    const t0 = Date.now();
    const rows = await querySpecs(await getPool(), { bizUnit });
    return res.json({ ok: true, data: { rows }, meta: { elapsedMs: Date.now() - t0, rowCount: rows.length } });
  } catch (e) { return sendError(res, e); }
}
