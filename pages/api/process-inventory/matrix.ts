// GET /api/process-inventory/matrix?companySeq=1&factUnit=0&fromDate=
// 브레이커 기종×부품×공정 보유분·가공중 매트릭스. READ-ONLY.
// 응답: { ok:true, data:{ cells, summary } } / { ok:false, error, code }
// 각 cell / summary 는 두 금액을 노출한다:
//   amount    = 단독(이 공정 외주단가 × 수량)
//   cumAmount = 누적(가공…이 공정 per-unit 외주단가 합 × 수량)
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈(런타임 webpack이 해석; 타입은 런타임 계약으로 충분)
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryMatrix } from '../../../lib/breakerInventory.mjs';

type Ok = { ok: true; data: { cells: any[]; summary: any[]; completed?: any[]; completedSummary?: any; allWan?: any[]; rowCounts?: any; negativeReport?: any; reconciliation?: any; revisionSeparation?: any; kijongCoverage?: any; amountCoverage?: any; powerCellCoverage?: any } };
type Err = { ok: false; error: string; code: string };

function toInt(v: unknown, dflt: number): number {
  if (v == null || v === '') return dflt;
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isFinite(n) ? n : dflt;
}

function toStr(v: unknown, dflt: string): string {
  if (v == null) return dflt;
  return String(Array.isArray(v) ? v[0] : v);
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<Ok | Err>
) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    return res.status(405).json({ ok: false, error: 'Method Not Allowed', code: 'METHOD_NOT_ALLOWED' });
  }

  const companySeq = toInt(req.query.companySeq, 1);
  const factUnit = toInt(req.query.factUnit, 0);
  // fromDate: YYYYMMDD 진행중 스코프 하한. 기본 ''(전체, 하한 없음) — 사용자 결정(LOCKED).
  const fromDate = toStr(req.query.fromDate, '');

  // 입력 검증(시스템 경계): fromDate는 공백 또는 8자리 숫자만 허용.
  if (fromDate !== '' && !/^\d{8}$/.test(fromDate)) {
    return res.status(400).json({ ok: false, error: 'fromDate must be empty or YYYYMMDD', code: 'BAD_REQUEST' });
  }

  try {
    const pool = await getPool();
    const data = await queryMatrix(pool, { companySeq, factUnit, fromDate });
    return res.status(200).json({ ok: true, data });
  } catch (error: any) {
    const msg = error?.message || 'Unknown error';
    // 접속/풀 오류는 503, 그 외 서버오류 500.
    const isConn = /ECONN|ETIMEOUT|login|connect|pool/i.test(msg);
    return res.status(isConn ? 503 : 500).json({
      ok: false,
      error: msg,
      code: isConn ? 'DB_UNAVAILABLE' : 'INTERNAL_ERROR',
    });
  }
}
