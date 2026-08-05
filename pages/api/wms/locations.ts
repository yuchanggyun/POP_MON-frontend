// GET /api/wms/locations — 로케이션 마스터 목록(조회 전용).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool, sql } from '../../../lib/db.mjs';
// @ts-ignore
import { requireSession } from '../../../lib/erp/reqSession.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  const sess = requireSession(req);
  if (!sess) return res.status(401).json({ ok: false, error: '로그인 필요', code: 'NO_SESSION' });
  const whSeq = Number(req.query.whSeq);
  if (!Number.isInteger(whSeq) || whSeq <= 0) return res.status(400).json({ ok: false, error: 'whSeq 필수', code: 'BAD_WH' });
  try {
    const pool = await getPool();
    const r = pool.request();
    r.input('WHSeq', sql.Int, whSeq);
    let where = 'CompanySeq=1 AND WHSeq=@WHSeq';
    if (req.query.status !== undefined && req.query.status !== '') {
      const st = Number(req.query.status);
      if (!Number.isInteger(st)) return res.status(400).json({ ok: false, error: 'status는 정수', code: 'BAD_PARAM' });
      r.input('Status', sql.Int, st);
      where += ' AND Status=@Status';
    }
    if (req.query.zone) {
      const zoneStr = String(req.query.zone);
      if (zoneStr.length > 10) return res.status(400).json({ ok: false, error: 'zone 길이 초과', code: 'BAD_PARAM' });
      r.input('Zone', sql.NVarChar(10), zoneStr);
      where += ' AND Zone=@Zone';
    }
    const rs = await r.query(`
      SELECT LocationSeq, LocationCode, Zone, Rack, Cell, LevelNo, LocationType, Status, SortOrder
        FROM EVDM_TWMSLocation WHERE ${where}
       ORDER BY Zone, SortOrder, Rack, Cell, LevelNo`);
    return res.status(200).json({ ok: true, data: { rows: rs.recordset } });
  } catch (e) {
    console.error('[wms/locations]', e);
    return res.status(500).json({ ok: false, error: '조회 실패', code: 'DB_ERROR' });
  }
}
