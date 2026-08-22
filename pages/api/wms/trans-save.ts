// POST /api/wms/trans-save — 수불 기록 저장(입고/이동/출고/예외) + 취소. 쓰기(게이트 기본 OFF).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { requireSession } from '../../../lib/erp/reqSession.mjs';
// @ts-ignore
import { sameOrigin } from '../../../lib/erp/guard.mjs';
// @ts-ignore
import { isWmsWriteEnabled } from '../../../lib/wmsLocationWrite.mjs';
// @ts-ignore
import { execTrans, cancelTrans } from '../../../lib/wmsTransWrite.mjs';
// @ts-ignore
import { findItemLocations } from '../../../lib/wmsQuery.mjs';

const STATUS_409 = new Set(['FROZEN', 'INSUFFICIENT', 'ALREADY_CANCELLED', 'NOT_OWNER_TODAY', 'LOC_NOT_CONFIRMED', 'BAD_LOCATION']);

async function respondError(res: NextApiResponse, e: any, pool: any, itemSeq?: number) {
  const code = e?.code || 'UNKNOWN';
  if (STATUS_409.has(code)) {
    const body: any = { ok: false, error: e.message, code };
    if (code === 'INSUFFICIENT' && pool && itemSeq) {
      body.alternatives = await findItemLocations(pool, { itemSeq });
    }
    return res.status(409).json(body);
  }
  if (String(code).startsWith('BAD_')) return res.status(400).json({ ok: false, error: e.message, code });
  console.error('[wms/trans-save]', e);
  return res.status(500).json({ ok: false, error: '처리 실패', code: 'DB_ERROR' });
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only', code: 'METHOD' });
  if (!sameOrigin(req)) return res.status(403).json({ ok: false, error: 'origin', code: 'ORIGIN' });
  if (!isWmsWriteEnabled()) return res.status(403).json({ ok: false, error: '쓰기 비활성(WMS_WRITE_ENABLED)', code: 'GATE_OFF' });
  const sess = requireSession(req);
  if (!sess) return res.status(401).json({ ok: false, error: '로그인 필요', code: 'NO_SESSION' });
  const b = req.body || {};
  const deviceInfo = req.headers['user-agent'];
  try {
    const pool = await getPool();
    if (b.mode === 'cancel') {
      try {
        const out = await cancelTrans(pool, { transSeq: b.transSeq, reason: b.reason, clientReqId: b.clientReqId }, sess.userSeq);
        return res.status(200).json({ ok: true, data: { transSeq: out.transSeq } });
      } catch (e: any) {
        return respondError(res, e, pool);
      }
    }
    const p = {
      transType: b.transType, clientReqId: b.clientReqId, itemSeq: b.itemSeq, qty: b.qty,
      fromLocationSeq: b.fromLocationSeq, toLocationSeq: b.toLocationSeq, lotNo: b.lotNo, reason: b.reason,
    };
    try {
      const out = await execTrans(pool, p, sess.userSeq, deviceInfo);
      return res.status(200).json({ ok: true, data: out.duplicated ? { transSeq: out.transSeq, duplicated: true } : { transSeq: out.transSeq } });
    } catch (e: any) {
      return respondError(res, e, pool, Number(b.itemSeq));
    }
  } catch (e) {
    console.error('[wms/trans-save]', e);
    return res.status(500).json({ ok: false, error: '처리 실패', code: 'DB_ERROR' });
  }
}
