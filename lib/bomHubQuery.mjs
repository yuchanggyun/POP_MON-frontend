// frontend/lib/bomHubQuery.mjs
// BOMHub 조회 통합화면(/bom-hub-query) — 사업부 제네릭 도메인 쿼리. 서버 전용(mssql 의존).
// Phase 1 scope: CP만 실호출 가능(read-only 확정). 클램프(web-copy)/일반(tbd)은 `sp`가 null이라
// 반드시 명확한 에러로 차단 — SP명을 임의로 지어내거나 다른 SP로 대체 호출하지 않는다.
// 근거: docs/superpowers/specs/_discovery/2026-07-26-bomhub-query-sp.md, frontend/lib/bomHubQueryCodes.mjs
import { execQuerySp } from './ksXml.mjs';
import { DIVISION_SP, pickPbomColumns } from './bomHubQueryCodes.mjs';

/**
 * 사업부별 DataBlock2 INDAT 필드 빌더 — 순수함수(DB 무관).
 * CP는 serial-based 5필드(CompanySeq/BizUnit/SpecSeq/SpecSerl/OrderInfoSeq) —
 * 호기별(/bom-hub)의 ModelSeq/SerialNo/ProdPlanSeq 세트와 다르다(discovery doc §CP 실측).
 * @param {'general'|'cp'|'clamp'} division
 * @param {{companySeq?:number, bizUnit:number, specSeq:number, specSerl:number, orderInfoSeq:number}} p
 */
export function buildPbomFields(division, p) {
  const cfg = DIVISION_SP[division];
  if (!cfg) throw new Error(`unknown division: ${division}`);
  return {
    CompanySeq: p.companySeq ?? 1,
    BizUnit: p.bizUnit,
    SpecSeq: p.specSeq,
    SpecSerl: p.specSerl,
    OrderInfoSeq: p.orderInfoSeq,
  };
}

/**
 * 사업부별 PBOM 소요자재 그리드 조회. READ-ONLY.
 * clamp(web-copy)/general(tbd)처럼 `sp`가 없거나 `pending:true`인 분할은 절대 EXEC하지 않고
 * 어떤 전략을 기다리는지 명시한 에러를 던진다(원본 SP로 폴백 금지 — Global Constraints).
 * @param {import('mssql').ConnectionPool} pool
 * @param {'general'|'cp'|'clamp'} division
 */
export async function queryDivisionPbom(pool, division, params) {
  const cfg = DIVISION_SP[division];
  if (!cfg) throw new Error(`unknown division: ${division}`);
  if (!cfg.sp || cfg.pending) {
    throw new Error(`${division} division not web-callable yet (${cfg.strategy} pending)`);
  }
  const rows = await execQuerySp(pool, cfg.sp, buildPbomFields(division, params));
  return rows.map(pickPbomColumns);
}
