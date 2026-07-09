// GET /api/process-inventory/trace?model=&part=&proc=&companySeq=1&fromDate=&includeFossil=0|1  (재emit: .next stale-emit 복구)
// 셀(기종·부품·공정) 드릴다운 — 생산계획번호 단위 추적. READ-ONLY.
// includeFossil 은 매트릭스 호출과 동일 값이어야 셀==Σ드릴다운 불변식이 성립 (기본 0 = 잔재 제외).
// 응답: { ok:true, data:{ rows } } / { ok:false, error, code }
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryTrace, PROC_MAP, COMPLETED_PROC } from '../../../lib/breakerInventory.mjs';

type Ok = { ok: true; data: { rows: any[] } };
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
  const model = toStr(req.query.model, '');
  const part = toStr(req.query.part, '');
  // 완성품번(선택 필터). 빈값이면 기종·부품만으로 드릴다운.
  const wanNo = toStr(req.query.wanNo, '');
  const procRaw = toStr(req.query.proc, '');
  // [R2/R3] 기록잔재 포함 토글 — matrix 와 동일 게이트 (기본 0 = 제외).
  const rawFossil = toStr(req.query.includeFossil, '0');
  const includeFossil = rawFossil === '1' || rawFossil.toLowerCase() === 'true';

  // 입력 검증(시스템 경계).
  //   행 그룹이 연삭품번(wanNo) 리비전 단위(2026-07-01). model + (part 또는 wanNo) 필수.
  //   wanNo 지정 시 = 유일 행 키(model 필터는 queryTrace 내부에서 건너뜀 — 파워셀 기종 표시와 오탈락 방지).
  if (!model || (!part && !wanNo)) {
    return res.status(400).json({ ok: false, error: 'model and (part or wanNo) are required', code: 'BAD_REQUEST' });
  }
  // proc 은 정수 공정(256/257/258/266) 또는 완성재고 가상 컬럼('완성').
  const isCompleted = procRaw === COMPLETED_PROC;
  const procNum = Number(procRaw);
  if (!isCompleted && !(procNum in PROC_MAP)) {
    return res.status(400).json({ ok: false, error: 'proc must be one of 256/257/258/266 or 완성', code: 'BAD_REQUEST' });
  }

  try {
    const pool = await getPool();
    const proc = isCompleted ? COMPLETED_PROC : procNum;
    const data = await queryTrace(pool, { companySeq, model, part, wanNo, proc, includeFossil });
    return res.status(200).json({ ok: true, data });
  } catch (error: any) {
    const msg = error?.message || 'Unknown error';
    const isConn = /ECONN|ETIMEOUT|login|connect|pool/i.test(msg);
    return res.status(isConn ? 503 : 500).json({
      ok: false,
      error: msg,
      code: isConn ? 'DB_UNAVAILABLE' : 'INTERNAL_ERROR',
    });
  }
}
