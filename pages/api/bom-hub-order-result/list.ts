// GET /api/bom-hub-order-result/list — 수주실적조회(클램프, 2003686) 단일 그리드. READ-ONLY. 무캐시.
// 원본: EVDM_SPDSpecOrderInfoResult_AT (svc 2002728, DataBlock3) — 실측 진짜 피벗(가로 크로스탭).
// 출력 컬럼은 FDate 기준 -3~+3개월 × 4구분으로 매 호출 달라지므로 meta.columns로 함께 반환한다(정적 그리드 금지).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryOrderResult } from '../../../lib/bomHubOrderResult.mjs';

type Column = { key: string; label: string; titleSeq: string; titleSeq2: string };
type Ok = { ok: true; data: { rows: any[] }; meta: { elapsedMs: number; rowCount: number; columns: Column[] } };
type Err = { ok: false; error: string; code: string };

function toInt(v: unknown): number | null {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// FDate는 SP 내부 로직상 8자리(yyyymmdd)가 아니면 열 정의가 깨진다(lib/bomHubOrderResult.mjs 헤더 참조) — 필수·형식 강제.
const FDATE_RE = /^\d{8}$/;

export default async function handler(req: NextApiRequest, res: NextApiResponse<Ok | Err>) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  }
  const bizUnit = toInt(req.query.bizUnit);
  const specSeq = toInt(req.query.specSeq);
  const fDate = String(Array.isArray(req.query.fDate) ? req.query.fDate[0] : req.query.fDate ?? '');
  if (!bizUnit || !specSeq) {
    return res.status(400).json({ ok: false, error: 'bizUnit/specSeq 필수', code: 'BAD_PARAM' });
  }
  if (!FDATE_RE.test(fDate)) {
    return res.status(400).json({ ok: false, error: 'fDate는 yyyymmdd 8자리여야 합니다', code: 'BAD_PARAM' });
  }
  try {
    const t0 = Date.now();
    const pool = await getPool();
    const { columns, rows } = await queryOrderResult(pool, { bizUnit, specSeq, fDate });
    return res.status(200).json({
      ok: true, data: { rows }, meta: { elapsedMs: Date.now() - t0, rowCount: rows.length, columns },
    });
  } catch (e: any) {
    console.error('[bom-hub-order-result/list]', e);
    return res.status(500).json({ ok: false, error: 'DB 조회 실패', code: 'DB_ERROR' });
  }
}
