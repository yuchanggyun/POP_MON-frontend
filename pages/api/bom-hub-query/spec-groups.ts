// GET /api/bom-hub-query/spec-groups?specSeq=&companySeq= — 관리그룹(SpecSerl) 카탈로그. READ-ONLY.
// 원본 테이블: Evdm_TPDSpecD (사양당 정적 목록, 주문/OrderInfoSeq 무관 — Phase 3 STEP 0 실측).
// 이 화면의 새 3번째 드릴 레벨: 사양(SpecSeq) → 주문(OrderInfoSeq, 기존 order-info 재사용, 필수) →
// 관리그룹(SpecSerl, 이 라우트) → PBOM. 이 라우트는 specSeq만으로 목록을 반환한다(주문과 무관).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { querySpecGroups } from '../../../lib/bomHubQuery.mjs';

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
  const specSeq = toInt(req.query.specSeq);
  if (!specSeq) {
    return res.status(400).json({ ok: false, error: 'specSeq 필수(양의 정수)', code: 'BAD_PARAM' });
  }
  const companySeq = toInt(req.query.companySeq) ?? 1;
  try {
    const pool = await getPool();
    const rows = await querySpecGroups(pool, specSeq, companySeq);
    return res.status(200).json({ ok: true, data: { rows } });
  } catch (e: any) {
    console.error('[bom-hub-query/spec-groups]', e);
    return res.status(500).json({ ok: false, error: 'DB 조회 실패', code: 'DB_ERROR' });
  }
}
