import { MetaCrudRegistry } from '../meta-crud/meta-crud.types';

/** POP 공정명등록_evdm (2003570) — docs/pop-meta-crud/2026-07-08-base-process-spec.md */
export const BASE_PROCESS_REGISTRY: MetaCrudRegistry = {
  screenKey: 'baseProcess',
  pgmSeq: 2003570,
  defaultServiceSeq: 2003115,
  queries: {
    masterList: { sp: 'evdm_SPDPOPBaseProcessQuery', dataBlock: 'DataBlock1' },
    detailList: { sp: 'evdm_SPDProcLocationQuery', dataBlock: 'DataBlock1' }, // 입력 DataBlock1(ProcSeq필터)
  },
  chains: {
    saveMaster: [
      { sp: 'evdm_SPDPOPBaseProcessCheck', input: 'original' },
      { sp: 'evdm_SPDPOPBaseProcessSave', input: 'previous' },
    ],
    saveDetail: [
      { sp: 'evdm_SPDLocationItemCheck', input: 'original' }, // 원본(화면3는 ProcTypeSeq 제공)
      { sp: 'evdm_SPDLocationItemSave', input: 'previous' },
    ],
  },
  chainDataBlocks: { saveMaster: 'DataBlock1', saveDetail: 'DataBlock2' },
  writeGateEnvKey: 'POP_META_BASEPROC_WRITE_ENABLED',
};
