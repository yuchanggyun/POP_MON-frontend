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
