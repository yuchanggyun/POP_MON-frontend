// GET /api/bom-hub-query/pbom?division=&companySeq=&bizUnit=&specSeq=&specSerl=&orderInfoSeq= — 사업부별 PBOM
// 소요자재 그리드 조회. READ-ONLY. 무캐시(항상 최신).
// Phase 2 scope: division=cp만 실호출 가능(read-only 확정, discovery doc §CP).
// Phase 3(clamp 활성화, 2026-07-27 / general 활성화, 2026-07-28): clamp·general 모두 _WEB 배포+검증
// 완료로 실호출 가능(pending=false) — 3개 분할(cp/clamp/general) 전부 라이브.
// 신규 미확정/미배포 분할이 생기면 lib(DIVISION_SP)에서 아직 웹 호출 불가로 표시되고, 이 라우트는 그 상태를
// EXEC 이전에 미리 확인해 500이 아닌 409 DIVISION_PENDING으로 명확히 응답한다(원본 SP로 폴백하거나
// 다른 SP를 지어내 호출하지 않는다).
//
// ⚠ SpecSerl 핸드오프: CP의 주 SP(EVDM_SPDGroupStructure_CP_PBOMQuery)는 serial-based 5필드
// (CompanySeq/BizUnit/SpecSeq/SpecSerl/OrderInfoSeq)를 요구한다. 2026-07-26 실측(probe:
// lib/__smoke__/bomHubQueryOrderInfoSpecSerl.probe.mjs) 결과 EVDM_SPDSpecOrderInfoQuery_WEB(order-info)와
// Evdm_SPDSpecMQuery_WEB(spec-structures) 어느 쪽 RAW recordset에도 SpecSerl 컬럼이 없다 — 이 두 조회만으로는
// specSerl을 도출할 수 없다. SpecSerl은 Evdm_TPDSpecD(SpecSeq당 관리그룹 카탈로그, OrderInfoSeq 무관)에서 오는
// 별도 선택지이며, 화면상 세 번째 드릴다운(사양구조 상세/관리그룹 선택)으로 보인다 — 그 선택 UI는 Phase 2 범위 밖
// (Phase 3 과제)이라 여기서는 specSerl을 클라이언트가 직접 넘기는 필수 파라미터로 받는다(추측 매핑 금지).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryDivisionPbom } from '../../../lib/bomHubQuery.mjs';
// @ts-ignore
import { DIVISION_SP } from '../../../lib/bomHubQueryCodes.mjs';

const DIVISIONS = ['general', 'cp', 'clamp'];

type Ok = { ok: true; data: { rows: any[] }; meta: { elapsedMs: number; rowCount: number } };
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
  const cfg = (DIVISION_SP as Record<string, any>)[division];
  if (!cfg || !cfg.sp || cfg.pending) {
    return res.status(409).json({
      ok: false,
      error: `${division} 분할은 아직 웹 조회를 지원하지 않습니다 (${cfg?.strategy ?? 'unknown'} 전략 대기 중)`,
      code: 'DIVISION_PENDING',
    });
  }
  const bizUnit = toInt(req.query.bizUnit);
  const specSeq = toInt(req.query.specSeq);
  const specSerl = toInt(req.query.specSerl);
  const orderInfoSeq = toInt(req.query.orderInfoSeq);
  const companySeq = toInt(req.query.companySeq) ?? 1;
  if (!bizUnit || !specSeq || !specSerl || !orderInfoSeq) {
    return res.status(400).json({
      ok: false, error: 'bizUnit/specSeq/specSerl/orderInfoSeq 필수(양의 정수)', code: 'BAD_PARAM',
    });
  }
  try {
    const t0 = Date.now();
    const pool = await getPool();
    // division은 위에서 DIVISIONS 화이트리스트로 검증됨 — queryDivisionPbom의 내부 buildPbomFields 호출부
    // JSDoc('general'|'cp'|'clamp')로부터 TS가 역추론한 매개변수 타입에 맞춰 캐스트(빌드 차단 사전수정).
    const rows = await queryDivisionPbom(pool, division as 'general' | 'cp' | 'clamp', {
      companySeq, bizUnit, specSeq, specSerl, orderInfoSeq,
    });
    return res.status(200).json({
      ok: true, data: { rows }, meta: { elapsedMs: Date.now() - t0, rowCount: rows.length },
    });
  } catch (e: any) {
    console.error('[bom-hub-query/pbom]', e);
    return res.status(500).json({ ok: false, error: 'DB 조회 실패', code: 'DB_ERROR' });
  }
}
