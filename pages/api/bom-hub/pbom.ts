// GET /api/bom-hub/pbom — 자재생산BOM 메인 조회. READ-ONLY. 무캐시(항상 최신).
// 원본: evdm_SPDPBOMALLQuery (실측 13s/6,725행 — lib 측 requestTimeout 60s).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryPbom } from '../../../lib/bomHub.mjs';
// @ts-ignore
import { PO_STATUS } from '../../../lib/bomHubCodes.mjs';

type Ok = { ok: true; data: { rows: any[] }; meta: { elapsedMs: number; rowCount: number } };
type Err = { ok: false; error: string; code: string };

function toInt(v: unknown): number | null {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n > 0 ? n : null;
}
function toFlag(v: unknown): boolean {
  return String(Array.isArray(v) ? v[0] : v ?? '0') === '1';
}

export default async function handler(req: NextApiRequest, res: NextApiResponse<Ok | Err>) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  }
  const bizUnit = toInt(req.query.bizUnit);
  const specSeq = toInt(req.query.specSeq);
  const modelSeq = toInt(req.query.modelSeq);
  const orderInfoSeq = toInt(req.query.orderInfoSeq);
  const serialNo = String(Array.isArray(req.query.serialNo) ? req.query.serialNo[0] : req.query.serialNo ?? '').trim();
  if (!bizUnit || !specSeq || !modelSeq || !orderInfoSeq || !serialNo || serialNo.length > 250) {
    return res.status(400).json({
      ok: false, error: 'bizUnit/specSeq/modelSeq/orderInfoSeq/serialNo 필수', code: 'BAD_PARAM',
    });
  }
  const poStatus = toInt(req.query.poStatus) ?? 2000279001;
  if (!PO_STATUS.some((s: any) => s.value === poStatus)) {
    return res.status(400).json({ ok: false, error: 'poStatus 코드 오류', code: 'BAD_PARAM' });
  }
  try {
    const t0 = Date.now();
    const pool = await getPool();
    const rows = await queryPbom(pool, {
      bizUnit, specSeq, modelSeq, serialNo, orderInfoSeq,
      prodPlanSeq: toInt(req.query.prodPlanSeq) ?? 0,
      poYn: toFlag(req.query.poYn), poStatus,
      isStop: toFlag(req.query.isStop), poChk: toFlag(req.query.poChk),
    });
    return res.status(200).json({
      ok: true, data: { rows }, meta: { elapsedMs: Date.now() - t0, rowCount: rows.length },
    });
  } catch (e: any) {
    console.error('[bom-hub/pbom]', e);
    return res.status(500).json({ ok: false, error: 'DB 조회 실패', code: 'DB_ERROR' });
  }
}
