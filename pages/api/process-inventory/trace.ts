// GET /api/process-inventory/trace?model=&part=&proc=&companySeq=1&fromDate=
// 셀(기종·부품·공정) 드릴다운 — 생산계획번호 단위 추적. READ-ONLY.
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
  const procRaw = toStr(req.query.proc, '');
  const fromDate = toStr(req.query.fromDate, '');

  // 입력 검증(시스템 경계).
  if (!model || !part) {
    return res.status(400).json({ ok: false, error: 'model and part are required', code: 'BAD_REQUEST' });
  }
  // proc 은 정수 공정(256/257/258/266) 또는 완성재고 가상 컬럼('완성').
  const isCompleted = procRaw === COMPLETED_PROC;
  const procNum = Number(procRaw);
  if (!isCompleted && !(procNum in PROC_MAP)) {
    return res.status(400).json({ ok: false, error: 'proc must be one of 256/257/258/266 or 완성', code: 'BAD_REQUEST' });
  }
  if (fromDate !== '' && !/^\d{8}$/.test(fromDate)) {
    return res.status(400).json({ ok: false, error: 'fromDate must be empty or YYYYMMDD', code: 'BAD_REQUEST' });
  }

  try {
    const pool = await getPool();
    const proc = isCompleted ? COMPLETED_PROC : procNum;
    const data = await queryTrace(pool, { companySeq, model, part, proc, fromDate });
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
