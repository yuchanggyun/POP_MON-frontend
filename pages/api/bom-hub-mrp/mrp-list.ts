// GET /api/bom-hub-mrp/mrp-list — MRP 마스터(SS1). READ-ONLY.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryMrpList } from '../../../lib/mrp.mjs';
// @ts-ignore
import { SERCH_FLAGS } from '../../../lib/mrpCodes.mjs';

function toInt(v: unknown): number {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n > 0 ? n : 0;
}
function toStr(v: unknown, max: number): string {
  const s = String(Array.isArray(v) ? v[0] : v ?? '').trim();
  return s.length <= max ? s : '';
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  const bizUnit = toInt(req.query.bizUnit);
  const specSeq = toInt(req.query.specSeq);
  if (!bizUnit || !specSeq) {
    // SP가 BizUnit/SpecSeq 필수 등호 (agent1 §1 — 0이면 0행)
    return res.status(400).json({ ok: false, error: 'bizUnit/specSeq 필수', code: 'BAD_PARAM' });
  }
  const serchFlag = toInt(req.query.serchFlag) || 2000295001;
  if (!SERCH_FLAGS.some((s: any) => s.value === serchFlag)) {
    return res.status(400).json({ ok: false, error: 'serchFlag 코드 오류', code: 'BAD_PARAM' });
  }
  const fromDate = toStr(req.query.fromDate, 8);
  const toDate = toStr(req.query.toDate, 8);
  if ((fromDate && !/^\d{8}$/.test(fromDate)) || (toDate && !/^\d{8}$/.test(toDate))) {
    return res.status(400).json({ ok: false, error: '일자는 YYYYMMDD', code: 'BAD_PARAM' });
  }
  try {
    const t0 = Date.now();
    const pool = await getPool();
    const rows = await queryMrpList(pool, {
      bizUnit, specSeq,
      orderSeq: toInt(req.query.orderSeq), monthly: toStr(req.query.monthly, 6),
      createUser: toInt(req.query.createUser), fromDate, toDate, serchFlag,
    });
    return res.status(200).json({ ok: true, data: { rows }, meta: { elapsedMs: Date.now() - t0, rowCount: rows.length } });
  } catch (e: any) {
    console.error('[bom-hub-mrp/mrp-list]', e);
    return res.status(500).json({ ok: false, error: 'DB 조회 실패', code: 'DB_ERROR' });
  }
}
