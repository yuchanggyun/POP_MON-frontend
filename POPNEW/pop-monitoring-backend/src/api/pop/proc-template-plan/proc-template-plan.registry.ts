import { MetaCrudRegistry } from '../meta-crud/meta-crud.types';

/**
 * POP 공정템플릿계획_evdm (2003606) — docs/pop-meta-crud/2026-07-20-proc-template-plan-spec.md
 * ★ 원본충실: MERGE-only 단일저장(Check 없음), DELETE 미지원, 조회 2소스(schedule/actual).
 * ★ 저장 대상 EVDM_TPDPOPTemplatePlan = 템플릿 단위 공유 스케줄(PK에 ProdPlanSeq 없음).
 * ★ 배제: PgmMethodSeq2 PBOMSave 고아 체인(EVDM_SPDMPSDailyMBOMOrderInfo*, _TCAPgmEvent 미바인딩),
 *   레거시 EVDM_TPDPOPTemplatePlanSave(부실 구버전). chainPipeline 미사용(단일 체인·키스레딩 없음).
 */
export const PROC_TEMPLATE_PLAN_REGISTRY: MetaCrudRegistry = {
  screenKey: 'procTemplatePlan',
  pgmSeq: 2003606,
  defaultServiceSeq: 2003109, // schedule Mtd4·actual Mtd5·save Mtd6
  queries: {
    // ⚠ candidates만 ServiceSeq 2003098(Mtd1) override — default 2003109과 다름(recon §1/§3-A).
    candidates: { sp: 'evdm_SPDPOPProcPlanQuery', dataBlock: 'DataBlock1', serviceSeq: 2003098 },
    schedule: { sp: 'evdm_SPDPOPProcTemplatView', dataBlock: 'DataBlock1' },
    actual: { sp: 'evdm_SPDPOPProcTemplatPlan', dataBlock: 'DataBlock1' },
  },
  chains: {
    // 단일 MERGE SP(Check 없음). execWriteChain이 1스텝 체인을 그대로 실행.
    save: [{ sp: 'EVDM_TPDPOPTemplatePlanCreate', input: 'original' }],
  },
  chainDataBlocks: { save: 'DataBlock2' },
  // chainPipeline 없음(단일 체인, injectKeys/exportKey/fan-out 불요).
  writeGateEnvKey: 'POP_META_TEMPLATEPLAN_WRITE_ENABLED',
};
