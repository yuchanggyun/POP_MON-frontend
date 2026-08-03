import { MetaCrudRegistry } from '../meta-crud/meta-crud.types';

/**
 * POP 공정계획생성_evdm (2003590) — spec 2026-08-03-plan-create-design.md
 * 12화면 유일 "생성기". 2-tier 이원 드릴(기존=TemplatPlan/신규=ViewPlan 미리보기).
 * 쓰기 5종: savePlan(KWF 2003099/2 재현)·saveAll/deleteAll(2003099/3, WorkingTag A/D)·
 * shiftAll/shiftProc(★direct 실테이블 UPDATE — config kind:"query" 오분류였음, recon §4-C).
 * serviceSeq 전부 2003109(스텝 ProcessServiceSeq 실측. 2003099는 DataBlock1 ShipDate 없는 구스키마 — 금지).
 * Save 스텝 input:'previous' = K-WF ParametersType 146002(Check 출력 = 채번된 행) 재현.
 */
export const PLAN_CREATE_REGISTRY: MetaCrudRegistry = {
  screenKey: 'planCreate',
  pgmSeq: 2003590,
  defaultServiceSeq: 2003109,
  queries: {
    list: { sp: 'evdm_SPDPOPProcPlanQuery', dataBlock: 'DataBlock1' },
    drillExisting: { sp: 'evdm_SPDPOPProcTemplatPlan', dataBlock: 'DataBlock1' },
    drillPreview: { sp: 'evdm_SPDPOPProcTemplatViewPlan', dataBlock: 'DataBlock2' },
  },
  chains: {
    savePlan: [
      { sp: 'evdm_SPDPOPProcPlanCheck', input: 'original' },
      { sp: 'evdm_SPDPOPProcPlanSave', input: 'previous' },
    ],
    // 일괄저장(A)과 일괄삭제(D)는 같은 체인 — WorkingTag로 갈린다(원본 Event37/Event9 동일 KWF).
    saveAll: [
      { sp: 'evdm_SPDPOPProcPlanAllCheck', input: 'original' },
      { sp: 'evdm_SPDPOPProcPlanAllSave', input: 'previous' },
    ],
    // ★ direct 쓰기(Check 없음). 1스텝이라도 execWriteChain 경유 = 단일 TX + Status 롤백.
    shiftAll: [{ sp: 'evdm_SPDPOPProcPlanResultUpdate', input: 'original' }],
    shiftProc: [{ sp: 'evdm_SPDPOPProcPlanResultChkProcUpdate', input: 'original' }],
  },
  chainDataBlocks: {
    savePlan: 'DataBlock2',
    saveAll: 'DataBlock1',
    shiftAll: 'DataBlock1',
    shiftProc: 'DataBlock2',
  },
  writeGateEnvKey: 'POP_META_PLANCREATE_WRITE_ENABLED',
};
