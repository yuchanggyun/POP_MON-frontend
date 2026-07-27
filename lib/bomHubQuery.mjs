// frontend/lib/bomHubQuery.mjs
// BOMHub 조회 통합화면(/bom-hub-query) — 사업부 제네릭 도메인 쿼리. 서버 전용(mssql 의존).
// Phase 3 완료(2026-07-28): cp(direct)/clamp(web-copy)/general(web-copy) 3개 분할 전부 실호출 가능.
// 미확정/미배포 분할이 생기면 `sp`가 null이거나 `pending:true`로 남아 반드시 명확한 에러로 차단된다 —
// SP명을 임의로 지어내거나 다른 SP로 대체 호출하지 않는다.
// 근거: docs/superpowers/specs/_discovery/2026-07-26-bomhub-query-sp.md, frontend/lib/bomHubQueryCodes.mjs
import sql from 'mssql';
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
 * `sp`가 없거나 `pending:true`인 분할(신규 미배포분)은 절대 EXEC하지 않고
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

/**
 * 관리그룹(SpecSerl) 카탈로그 — Evdm_TPDSpecD, 사양(SpecSeq)당 정적 목록(주문/OrderInfoSeq 무관).
 * Phase 3 STEP 0 실측(2026-07-27, lib/__smoke__/bomHubQueryPhase3DrillModel.probe.mjs):
 *   - SpecSeq=2002240(BizUnit=33)에서 82행 실측 (관리그룹 = 회로도/서류/부품군 등).
 *   - PBOM SP(EVDM_SPDGroupStructure_CP_PBOMQuery)는 OrderInfoSeq=0(주문 무관)으로 호출 시 0행 —
 *     즉 관리그룹 목록 자체는 주문과 무관하지만, PBOM 조회는 실 OrderInfoSeq가 필수(선택 사항 아님).
 *   - 표시명 컬럼 = SpecDetailNameK(한글) 우선, 없으면 SpecDetailName(영문).
 * 원시 SELECT(파라미터화, SP 아님) — Evdm_TPDSpecD는 화이트리스트 SP 목록과 무관한 단순 카탈로그 테이블.
 * @param {import('mssql').ConnectionPool} pool
 * @param {number} specSeq
 * @param {number} [companySeq=1]
 */
export async function querySpecGroups(pool, specSeq, companySeq = 1) {
  const rs = await pool.request()
    .input('companySeq', sql.Int, companySeq)
    .input('specSeq', sql.Int, specSeq)
    .query(`
      SELECT CompanySeq, BizUnit, SpecSeq, SpecSerl, SpecGroupSerl, ControlNo, ManageCode,
             SpecDetailName, SpecDetailNameK, ProcSeq
        FROM Evdm_TPDSpecD
       WHERE CompanySeq = @companySeq AND SpecSeq = @specSeq
       ORDER BY SpecSerl`);
  return rs.recordset.map((r) => ({
    ...r,
    GroupName: r.SpecDetailNameK || r.SpecDetailName || `그룹#${r.SpecSerl}`,
  }));
}
