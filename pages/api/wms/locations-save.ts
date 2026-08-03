// POST /api/wms/locations-save — 로케이션 신설/속성수정/폐기. 쓰기(게이트 기본 OFF).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { requireSession } from '../../../lib/erp/reqSession.mjs';
// @ts-ignore
import { sameOrigin } from '../../../lib/erp/guard.mjs';
// @ts-ignore
import { isWmsWriteEnabled, saveLocation, retireLocation } from '../../../lib/wmsLocationWrite.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only', code: 'METHOD' });
  if (!sameOrigin(req)) return res.status(403).json({ ok: false, error: 'origin', code: 'ORIGIN' });
  if (!isWmsWriteEnabled()) return res.status(403).json({ ok: false, error: '쓰기 비활성(WMS_WRITE_ENABLED)', code: 'GATE_OFF' });
  const sess = requireSession(req);
  if (!sess) return res.status(401).json({ ok: false, error: '로그인 필요', code: 'NO_SESSION' });
  const b = req.body || {};
  try {
    const pool = await getPool();
    if (b.mode === 'retire') {
      const locationSeq = Number(b.locationSeq);
      if (!Number.isInteger(locationSeq) || locationSeq <= 0) return res.status(400).json({ ok: false, error: 'locationSeq 필수', code: 'BAD_PARAM' });
      const out = await retireLocation(pool, locationSeq, sess.userSeq);
      if (!out.ok) return res.status(409).json({ ok: false, error: out.code === 'HAS_STOCK' ? '재고가 있어 폐기 불가' : '진행 중 실사에 포함', code: out.code });
      return res.status(200).json({ ok: true, data: {} });
    }
    const out = await saveLocation(pool, b, sess.userSeq);
    return res.status(200).json({ ok: true, data: { locationSeq: out.locationSeq } });
  } catch (e: any) {
    if (e?.code && String(e.code).startsWith('BAD_')) return res.status(400).json({ ok: false, error: e.message, code: e.code });
    if (e?.number === 2601 || e?.number === 2627) return res.status(409).json({ ok: false, error: '이미 존재하는 코드', code: 'DUP_CODE' });
    console.error('[wms/locations-save]', e);
    return res.status(500).json({ ok: false, error: '저장 실패', code: 'DB_ERROR' });
  }
}
