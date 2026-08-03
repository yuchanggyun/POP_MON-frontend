// GET /api/bom-hub-mgmt/structures?bizUnit=&specSeq= — SS1 사양구조(+_lock, 필드 스냅샷). READ-ONLY.
// 원본: EVDM_SPDSpecStructureQuery (원본 SP 그대로 재사용 — @PgmSeq 분기 없음, 화이트리스트 기존 등재 :351).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryStructures } from '../../../lib/bomHubMgmt.mjs';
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
    const t0 = Date.now();
    const rows = await queryStructures(await getPool(), { bizUnit, specSeq });
    return res.json({ ok: true, data: { rows }, meta: { elapsedMs: Date.now() - t0, rowCount: rows.length } });
  } catch (e) { return sendError(res, e); }
}
