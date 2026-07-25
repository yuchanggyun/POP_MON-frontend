// GET /api/bom-hub-query/order-info?division=&bizUnit=&specSeq=&inOutCheckYN=0|1 — 생산계획(호기) 목록. READ-ONLY.
// 원본: EVDM_SPDSpecOrderInfoQuery_WEB (bom-hub/order-info.ts와 동일 SP·매핑).
// division은 사업부 셀렉터 계약 일관성을 위해 검증만 한다 — SP 호출 자체는 BizUnit 기반으로 division과 무관
// (2026-07-26 실측: BizUnit=33(CP)에서도 정상 동작, discovery doc §Task0.3/CP).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryOrderInfo } from '../../../lib/bomHub.mjs';

const DIVISIONS = ['general', 'cp', 'clamp'];

type Ok = { ok: true; data: { rows: any[] } };
type Err = { ok: false; error: string; code: string };

function toInt(v: unknown): number | null {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse<Ok | Err>) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  }
  const division = String(Array.isArray(req.query.division) ? req.query.division[0] : req.query.division ?? '');
  if (!DIVISIONS.includes(division)) {
    return res.status(400).json({ ok: false, error: 'division 오류(general|cp|clamp)', code: 'BAD_PARAM' });
  }
  const bizUnit = toInt(req.query.bizUnit);
  const specSeq = toInt(req.query.specSeq);
  if (!bizUnit || !specSeq) {
    return res.status(400).json({ ok: false, error: 'bizUnit/specSeq 필수(양의 정수)', code: 'BAD_PARAM' });
  }
  const inOutCheckYN = String(req.query.inOutCheckYN ?? '1') === '1';
  try {
    const pool = await getPool();
    const rows = await queryOrderInfo(pool, { bizUnit, specSeq, inOutCheckYN });
    return res.status(200).json({ ok: true, data: { rows } });
  } catch (e: any) {
    console.error('[bom-hub-query/order-info]', e);
    return res.status(500).json({ ok: false, error: 'DB 조회 실패', code: 'DB_ERROR' });
  }
}
