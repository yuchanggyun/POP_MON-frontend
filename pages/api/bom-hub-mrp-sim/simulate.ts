// POST /api/bom-hub-mrp-sim/simulate — 선택 호기 자재 집계 시뮬. READ-ONLY (SP 조회전용).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { querySimulate } from '../../../lib/mrpSim.mjs';
// @ts-ignore
import { dedupeSimOrders } from '../../../lib/mrpSimCodes.mjs';

const ORDERS_MAX = 100;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only', code: 'METHOD' });
  const { bizUnit, orders } = req.body ?? {};
  const biz = Number(bizUnit);
  if (!Number.isInteger(biz) || biz <= 0) return res.status(400).json({ ok: false, error: 'bizUnit 필수', code: 'BAD_PARAM' });
  if (!Array.isArray(orders) || orders.length === 0 || orders.length > ORDERS_MAX) {
    return res.status(400).json({ ok: false, error: `orders 1~${ORDERS_MAX}건`, code: 'BAD_PARAM' });
  }
  // 각 호기 재구성 (허용 필드만: specSeq/orderInfoSeq 정수>0)
  const clean: { specSeq: number; orderInfoSeq: number }[] = [];
  for (let i = 0; i < orders.length; i += 1) {
    const o = orders[i] ?? {};
    const specSeq = Number((o as any).specSeq); const orderInfoSeq = Number((o as any).orderInfoSeq);
    if (!Number.isInteger(specSeq) || specSeq <= 0 || !Number.isInteger(orderInfoSeq) || orderInfoSeq <= 0) {
      return res.status(400).json({ ok: false, error: `orders[${i}] specSeq/orderInfoSeq 오류`, code: 'BAD_PARAM' });
    }
    clean.push({ specSeq, orderInfoSeq });
  }
  try {
    const t0 = Date.now();
    const deduped = dedupeSimOrders(clean);
    const pool = await getPool();
    const rows = await querySimulate(pool, biz, deduped);
    return res.status(200).json({ ok: true, data: { rows }, meta: { elapsedMs: Date.now() - t0, rowCount: rows.length, orderCount: deduped.length } });
  } catch (e: any) {
    console.error('[bom-hub-mrp-sim/simulate]', e);
    return res.status(500).json({ ok: false, error: '시뮬 조회 실패', code: 'DB_ERROR' });
  }
}
