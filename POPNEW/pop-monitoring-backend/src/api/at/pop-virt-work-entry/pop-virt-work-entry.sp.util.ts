/**
 * 가상 작업지시 화면이 EXEC 가능한 읽기 SP 화이트리스트 (전부 DML 0건 실측 —
 * 화면6 스펙 docs/pop-meta-crud/2026-07-20-proc-template-plan-spec.md §2·§3-A).
 */
export const POP_VIRT_SP_WHITELIST = {
  /** 템플릿 공정 전개 (재귀CTE 구조 조회, TemplateSeq 1개 입력) */
  evdm_SPDPOPProcTemplatView: { serviceSeq: 2003109 },
  /** 실 POP 생산계획 후보 (7파라미터, PoPProcSeq 포함 반환) */
  evdm_SPDPOPProcPlanQuery: { serviceSeq: 2003098 },
} as const;

export type PopVirtWhitelistedSp = keyof typeof POP_VIRT_SP_WHITELIST;

/** SP 실행 컨텍스트 PgmSeq — 원화면 공정템플릿계획(2003606) 준용 */
export const POP_VIRT_PGM_SEQ = 2003606;

export function assertVirtSpWhitelisted(
  spName: string,
): asserts spName is PopVirtWhitelistedSp {
  if (!(spName in POP_VIRT_SP_WHITELIST)) {
    throw new Error(`SP not whitelisted (virt read-only gate): ${spName}`);
  }
}

/**
 * plan-link 원클릭 체인이 EXEC 가능한 쓰기 SP (recon docs/pop-virt-plan-link/2026-07-22-mps-chain-recon.md
 * §A.1/§B.2/§D.3 실측 — 이 3종 외 EXEC 금지).
 * - _SPDMPSProdPlanCheck/_SPDMPSProdPlanSave: ServiceSeq=5295 (§A.1 앵커 확인 + §B.2 스키마 소유 판정 verdict)
 * - evdm_SPDPOPProcPlanSave: ServiceSeq=2003109 (§D.3 스키마 소유 판정 verdict — 2003099⊆2003109 포함관계)
 */
export const POP_PLANLINK_WRITE_SP = {
  _SPDMPSProdPlanCheck: { serviceSeq: 5295 },
  _SPDMPSProdPlanSave: { serviceSeq: 5295 },
  evdm_SPDPOPProcPlanSave: { serviceSeq: 2003109 },
} as const;

export type PopPlanLinkWhitelistedSp = keyof typeof POP_PLANLINK_WRITE_SP;

export function assertPlanLinkSpWhitelisted(
  spName: string,
): asserts spName is PopPlanLinkWhitelistedSp {
  if (!(spName in POP_PLANLINK_WRITE_SP)) {
    throw new Error(`SP not whitelisted (plan-link write gate): ${spName}`);
  }
}
