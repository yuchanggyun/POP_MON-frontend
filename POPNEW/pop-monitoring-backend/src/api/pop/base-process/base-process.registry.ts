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
  // A/U happy-path 키스레딩의 선언형 재표현(스펙 §4.1). 실행 원자·봉투블록은 chains/chainDataBlocks 그대로.
  // saveMaster: 채번 ProcSeq(WorkingTag='A')를 scalar export → saveDetail: 부모키 ProcSeq(문자열) 주입.
  // ※ D-path(saveWithMasterDelete)·모호부모 가드는 서비스 정책으로 잔존(파이프라인 미포함).
  chainPipeline: [
    {
      key: 'saveMaster',
      source: 'master',
      dataBlock: 'DataBlock1',
      exportKey: { field: 'ProcSeq', scope: 'scalar' },
    },
    {
      key: 'saveDetail',
      source: 'detail',
      dataBlock: 'DataBlock2',
      injectKeys: [{ field: 'ProcSeq', from: 'saveMaster', type: 'string' }],
    },
  ],
  writeGateEnvKey: 'POP_META_BASEPROC_WRITE_ENABLED',
};
