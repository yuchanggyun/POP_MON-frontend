// GET/PATCH/DELETE /api/bom-hub-mrp-sim/history/[id] — 시뮬 이력 단건 조회/보관표시/삭제.
// PATCH·DELETE는 MRP_SIMLOG_WRITE_ENABLED 게이트(기본 OFF) — OFF면 403 GATED, 본문 검증 이전 차단.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../../lib/db.mjs';
// @ts-ignore
import { isSimLogWriteEnabled, getSimLog, patchSimLog, deleteSimLog } from '../../../../lib/mrpSimLog.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const idNum = Number(req.query.id);
  if (!Number.isInteger(idNum) || idNum <= 0) {
    return res.status(400).json({ ok: false, error: 'id는 양의 정수여야 합니다', code: 'BAD_PARAM' });
  }

  if (req.method === 'GET') {
    try {
      const pool = await getPool();
      const result = await getSimLog(pool, idNum);
      if (!result) return res.status(404).json({ ok: false, code: 'NOT_FOUND' });
      return res.status(200).json({ ok: true, data: result });
    } catch (e: any) {
      console.error('[bom-hub-mrp-sim/history/[id]] GET', e);
      return res.status(500).json({ ok: false, error: '이력 조회 실패', code: 'DB_ERROR' });
    }
  }

  if (req.method === 'PATCH') {
    // 게이트 최우선 — 본문 검증 이전에 차단.
    if (!isSimLogWriteEnabled()) {
      return res.status(403).json({ ok: false, gated: true, code: 'GATED' });
    }
    const { archived, memo } = req.body ?? {};
    if (archived === undefined && memo === undefined) {
      return res.status(400).json({ ok: false, error: 'archived 또는 memo 중 하나는 필요', code: 'BAD_PARAM' });
    }
    if (archived !== undefined && archived !== '0' && archived !== '1') {
      return res.status(400).json({ ok: false, error: "archived는 '0'|'1'만 허용", code: 'BAD_PARAM' });
    }
    if (memo !== undefined && memo !== null && typeof memo !== 'string') {
      return res.status(400).json({ ok: false, error: 'memo는 문자열|null만 허용', code: 'BAD_PARAM' });
    }
    try {
      const pool = await getPool();
      const result = await patchSimLog(pool, idNum, { archived, memo });
      if (!result.updated) return res.status(404).json({ ok: false, code: 'NOT_FOUND' });
      return res.status(200).json({ ok: true });
    } catch (e: any) {
      console.error('[bom-hub-mrp-sim/history/[id]] PATCH', e);
      return res.status(500).json({ ok: false, error: '이력 수정 실패', code: 'DB_ERROR' });
    }
  }

  if (req.method === 'DELETE') {
    if (!isSimLogWriteEnabled()) {
      return res.status(403).json({ ok: false, gated: true, code: 'GATED' });
    }
    try {
      const pool = await getPool();
      const result = await deleteSimLog(pool, idNum);
      if (!result.deleted) return res.status(404).json({ ok: false, code: 'NOT_FOUND' });
      return res.status(200).json({ ok: true });
    } catch (e: any) {
      console.error('[bom-hub-mrp-sim/history/[id]] DELETE', e);
      return res.status(500).json({ ok: false, error: '이력 삭제 실패', code: 'DB_ERROR' });
    }
  }

  return res.status(405).json({ ok: false, error: 'GET/PATCH/DELETE only', code: 'METHOD' });
}
