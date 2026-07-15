// POST /api/bom-hub-mrp-sim/simulate — 선택 호기 자재 집계 시뮬. READ-ONLY (SP 조회전용).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { querySimulate } from '../../../lib/mrpSim.mjs';
// @ts-ignore
import { dedupeSimOrders } from '../../../lib/mrpSimCodes.mjs';
// @ts-ignore
import { isSimLogWriteEnabled, insertSimLog, cleanupTempLogs } from '../../../lib/mrpSimLog.mjs';

const ORDERS_MAX = 100;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only', code: 'METHOD' });
  const { bizUnit, orders, calcMode } = req.body ?? {};
  const mode = Number(calcMode) === 2 ? 2 : 1;
  const biz = Number(bizUnit);
  if (!Number.isInteger(biz) || biz <= 0) return res.status(400).json({ ok: false, error: 'bizUnit 필수', code: 'BAD_PARAM' });
  if (!Array.isArray(orders) || orders.length === 0 || orders.length > ORDERS_MAX) {
    return res.status(400).json({ ok: false, error: `orders 1~${ORDERS_MAX}건`, code: 'BAD_PARAM' });
  }
  // 각 호기 재구성 (허용 필드: specSeq/orderInfoSeq 정수>0 + 표시용 선택 필드 serialNo/modelName/qty)
  const clean: { specSeq: number; orderInfoSeq: number; serialNo?: string; modelName?: string; qty?: number }[] = [];
  for (let i = 0; i < orders.length; i += 1) {
    const o = orders[i] ?? {};
    const specSeq = Number((o as any).specSeq); const orderInfoSeq = Number((o as any).orderInfoSeq);
    if (!Number.isInteger(specSeq) || specSeq <= 0 || !Number.isInteger(orderInfoSeq) || orderInfoSeq <= 0) {
      return res.status(400).json({ ok: false, error: `orders[${i}] specSeq/orderInfoSeq 오류`, code: 'BAD_PARAM' });
    }
    const item: { specSeq: number; orderInfoSeq: number; serialNo?: string; modelName?: string; qty?: number } = { specSeq, orderInfoSeq };
    if (typeof (o as any).serialNo === 'string') item.serialNo = (o as any).serialNo.slice(0, 50);
    if (typeof (o as any).modelName === 'string') item.modelName = (o as any).modelName.slice(0, 100);
    if ((o as any).qty !== undefined) {
      const q = Number((o as any).qty);
      item.qty = Number.isFinite(q) ? q : 0;
    }
    clean.push(item);
  }
  try {
    const t0 = Date.now();
    const deduped = dedupeSimOrders(clean);
    const pool = await getPool();
    const rows = await querySimulate(pool, biz, deduped, mode);
    // 이력 자동저장(게이트 OFF 시 무동작) — 실패해도 시뮬 응답은 정상(로그만).
    let simLogSeq: number | null = null;
    try {
      if (isSimLogWriteEnabled()) {
        const specNameRaw = (req.body ?? {}).specName;
        const specName = typeof specNameRaw === 'string' ? specNameRaw.slice(0, 100) : null;
        const saved = await insertSimLog(pool, {
          bizUnit: biz, specSeq: deduped[0]?.specSeq ?? 0, specName,
          orders: deduped, // clean 재구성 단계에서 표시 필드를 흡수해 두었으므로 dedupe 결과가 곧 표시용 요약
          rows,
          calcMode: mode,
        });
        if (saved.ok) {
          simLogSeq = saved.simLogSeq;
          await cleanupTempLogs(pool);
        }
      }
    } catch (e) {
      console.error('[bom-hub-mrp-sim/simulate] 이력 저장 실패(시뮬 응답은 정상)', e);
    }
    return res.status(200).json({ ok: true, data: { rows }, meta: { elapsedMs: Date.now() - t0, rowCount: rows.length, orderCount: deduped.length, simLogSeq, calcMode: mode } });
  } catch (e: any) {
    console.error('[bom-hub-mrp-sim/simulate]', e);
    return res.status(500).json({ ok: false, error: '시뮬 조회 실패', code: 'DB_ERROR' });
  }
}
