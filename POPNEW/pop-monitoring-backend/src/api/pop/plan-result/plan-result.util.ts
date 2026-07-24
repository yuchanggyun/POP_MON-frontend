export const PLAN_RESULT_PGM_SEQ = 2003597;

/**
 * READ-ONLY SP 화이트리스트.
 *
 * 원화면 PgmSeq 2003597 (POP 공정계획결과조회_evdm)의 조회 체인 2종 +
 * 조회조건 코드헬프 1종만 등록. 브리프 A표 probe PASS분(SELECT-only 확인 완료).
 * 저장/체크 SP 6종(evdm_SPDPOPProcPlanResultUpdate 등)은 전부 helptext로
 * 실쓰기 확인되어 등재 금지 — brief §H 참조.
 * (근거: .tmp/pop-web-batch1/briefs/pop-web-batch1-plan-result-brief.md §A, §H)
 */
export const PLAN_RESULT_SP_WHITELIST = {
  // 본조회 — SSNew 결과그리드 (25컬럼, probe-1/2/3.txt)
  evdm_SPDPOPProcPlanResultQuery: { serviceSeq: 2003101 },
  // 보조조회 — GridCanvasC16 (probe-master-1/2/3.txt, 실렌더 여부는 Task 7 판정에 따름)
  evdm_SPDPOPProcPlanQuery: { serviceSeq: 2003098 },
  // 코드헬프 — 생산사업장(FactUnit) 콤보. 브리프 D표 콤보 소스 미검출로
  // src/api/pop/proc-type-work/proc-type-work.util.ts의 구현을 복제(cross-import 금지 규칙).
  _SCACodeHelpFactUnit: { codeHelpSeq: 60001 },
} as const;

export type PlanResultWhitelistedSp = keyof typeof PLAN_RESULT_SP_WHITELIST;

export function assertPlanResultSpWhitelisted(
  spName: string,
): asserts spName is PlanResultWhitelistedSp {
  if (!(spName in PLAN_RESULT_SP_WHITELIST)) {
    throw new Error(`SP not whitelisted (read-only gate): ${spName}`);
  }
}

function escapeXml(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function buildEnvelope(fields: Record<string, unknown>): string {
  const inner = Object.entries(fields)
    .map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`)
    .join('');
  return `<ROOT><DataBlock1>${inner}</DataBlock1></ROOT>`;
}
