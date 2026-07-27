import { MetaCrudRegistry } from '../meta-crud/meta-crud.types';

/**
 * POP 제품/공정 사양관리_evdm (2003612) — docs/superpowers/specs/2026-07-26-proc-spec-design.md
 * 3-tier 드릴 조회 + 단일테이블 D/U/A 저장. serviceSeq 2003113 단일(_TCAServiceDataBlockSQL 실측).
 * 저장 SP evdm_SPDPOPTempSpecSave: per-row WorkingTag, UPDATE는 CHK_YN/Remark만. 대상 EVDM_TPDPOPProcSpec.
 * 배제(클론잔재, _TCAPgmEvent 미바인딩): Mtd1/2/5/6/8/9/10, 그리드 C137 — recon §5/§7.
 */
export const PROC_SPEC_REGISTRY: MetaCrudRegistry = {
  screenKey: 'procSpec',
  pgmSeq: 2003612,
  defaultServiceSeq: 2003113,
  queries: {
    list: { sp: 'evdm_SPDPOPTempSpecQuery', dataBlock: 'DataBlock1' },
    procTypes: { sp: 'evdm_SPDPOPProcTypeSpecQuery', dataBlock: 'DataBlock1' },
    items: { sp: 'evdm_SPDPOPProcItemSpecQuery', dataBlock: 'DataBlock2' },
  },
  chains: {
    save: [{ sp: 'evdm_SPDPOPTempSpecSave', input: 'original' }],
  },
  chainDataBlocks: { save: 'DataBlock2' },
  writeGateEnvKey: 'POP_META_PROCSPEC_WRITE_ENABLED',
};
