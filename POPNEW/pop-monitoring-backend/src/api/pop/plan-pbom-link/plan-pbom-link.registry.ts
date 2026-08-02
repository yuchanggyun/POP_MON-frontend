import { MetaCrudRegistry } from '../meta-crud/meta-crud.types';

/**
 * POP 생산계획PBOM/공정 연결관리_evdm (2003625) — spec 2026-08-03-plan-pbom-link-design.md
 * 화면7 구조쌍. 저장=Check→Save 2스텝(execWriteChain, chainPipeline 불요). 대상 EVDM_PBOMProcTypeSeq.
 * serviceSeq: list/items/save=2003136(DataBlock1), procTypes=2003113(화면7 공유 SP override).
 */
export const PLAN_PBOM_LINK_REGISTRY: MetaCrudRegistry = {
  screenKey: 'planPbomLink',
  pgmSeq: 2003625,
  defaultServiceSeq: 2003136,
  queries: {
    list: { sp: 'evdm_SPDPOPTempPBomQuery', dataBlock: 'DataBlock1' },
    procTypes: { sp: 'evdm_SPDPOPProcTypeSpecQuery', dataBlock: 'DataBlock1', serviceSeq: 2003113 },
    items: { sp: 'evdm_SPDPOPPBomProcQuery2', dataBlock: 'DataBlock1' },
  },
  chains: {
    // Check→Save 2스텝. execWriteChain가 순차 실행 — Check가 Status!=0 세팅 시 rollback→Save 미실행.
    save: [
      { sp: 'evdm_SPDPOPBomProcCheck', input: 'original' },
      { sp: 'evdm_SPDPOPBomProcSave', input: 'original' },
    ],
  },
  chainDataBlocks: { save: 'DataBlock1' },
  writeGateEnvKey: 'POP_META_PLANPBOMLINK_WRITE_ENABLED',
};
