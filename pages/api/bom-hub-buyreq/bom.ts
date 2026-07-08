// POST /api/bom-hub-buyreq/bom — 자재생산BOM(SSNew2) 집계. 다중 선택 호기 → body. READ-ONLY.
// 원본: evdm_SPDPBOMChkQuery (화면 FrmPDGroupStructureBuyReq_evdm, PgmSeq=2003497).
// 무캐시(항상 최신). body.orders는 queryOrderInfo 출력에서 사용자가 체크한 항목들
// {specSeq, modelSeq, serialNo, orderInfoSeq, prodPlanSeq}[].
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryBomAggregate } from '../../../lib/bomHubBuyReq.mjs';
// @ts-ignore
import { PO_STATUS_OPTIONS } from '../../../lib/bomHubBuyReqCodes.mjs';

type Ok = { ok: true; data: { rows: any[] }; meta: { elapsedMs: number; rowCount: number } };
type Err = { ok: false; error: string; code: string };

const MAX_ORDERS = 1000;

function toInt(v: unknown): number | null {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n > 0 ? n : null;
}
function toFlag(v: unknown): boolean {
  return String(Array.isArray(v) ? v[0] : v ?? '0') === '1';
}

export default async function handler(req: NextApiRequest, res: NextApiResponse<Ok | Err>) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'POST only', code: 'METHOD' });
  }
  const body = req.body ?? {};
  const bizUnit = toInt(body.bizUnit);
  if (!bizUnit) {
    return res.status(400).json({ ok: false, error: 'bizUnit 필수(양의 정수)', code: 'BAD_PARAM' });
  }
  const orders = body.orders;
  if (!Array.isArray(orders) || orders.length === 0) {
    return res.status(400).json({ ok: false, error: '선택된 호기가 없습니다', code: 'BAD_PARAM' });
  }
  if (orders.length > MAX_ORDERS) {
    return res.status(400).json({ ok: false, error: `선택 호기는 최대 ${MAX_ORDERS}건까지 가능합니다`, code: 'TOO_MANY' });
  }
  if (!orders.every((o: unknown) => o !== null && typeof o === 'object' && !Array.isArray(o))) {
    return res.status(400).json({ ok: false, error: 'orders 항목 형식 오류', code: 'BAD_PARAM' });
  }
  const poStatus = toInt(body.poStatus) ?? 2000279001;
  if (!PO_STATUS_OPTIONS.some((s: any) => s.value === poStatus)) {
    return res.status(400).json({ ok: false, error: 'poStatus 코드 오류', code: 'BAD_PARAM' });
  }
  try {
    const t0 = Date.now();
    const pool = await getPool();
    const rows = await queryBomAggregate(pool, {
      bizUnit, orders,
      poYn: toFlag(body.poYn), poStatus,
      isStop: toFlag(body.isStop), poChk: toFlag(body.poChk),
    });
    return res.status(200).json({
      ok: true, data: { rows }, meta: { elapsedMs: Date.now() - t0, rowCount: rows.length },
    });
  } catch (e: any) {
    console.error('[bom-hub-buyreq/bom]', e);
    return res.status(500).json({ ok: false, error: 'BOM 집계 조회 실패', code: 'DB_ERROR' });
  }
}
