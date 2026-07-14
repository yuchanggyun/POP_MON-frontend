import { MetaCrudRegistry } from '../meta-crud/meta-crud.types';

/**
 * POP 공정흐름유형등록_evdm (2003569) — docs/pop-meta-crud/2026-07-14-proc-type-spec.md
 * 3-tier 마스터-디테일: 마스터(EVDM_TPDPOPProcType, ProcTypeSeq 채번) →
 *   Item(EVDM_TPDPOPProcTypeItem, 부모 ProcTypeSeq int, Serl 채번) →
 *   Sub(EVDM_TPDPOPProcTypeItemSub, 논리키 ProcTypeSeq+Serl, write-only 미러).
 * 디테일 1그리드 → Item + Sub fan-out.
 */
export const PROC_TYPE_REGISTRY: MetaCrudRegistry = {
  screenKey: 'procType',
  pgmSeq: 2003569,
  defaultServiceSeq: 2003045, // 마스터·Item. Sub 체인은 스텝별 serviceSeq=2003047 override.
  queries: {
    masterList: { sp: 'evdm_SPDPOPProcTypeQuery', dataBlock: 'DataBlock1' },
    // 디테일 드릴 — config actions 미포함(Lua 소싱) → 수동 배선. 입력 DataBlock1(ProcTypeSeq 필터).
    detailList: { sp: 'evdm_SPDPOPProcTypeSubQuery', dataBlock: 'DataBlock1' },
  },
  chains: {
    saveMaster: [
      { sp: 'evdm_SPDPOPProcTypeCheck', input: 'original' },
      { sp: 'evdm_SPDPOPProcTypeSave', input: 'previous' },
    ],
    saveItem: [
      { sp: 'evdm_SPDPOPProcTypeItemCheck', input: 'original' },
      { sp: 'evdm_SPDPOPProcTypeItemSave', input: 'previous' },
    ],
    saveSub: [
      // ⚠ 반드시 _POP 변형(대상 EVDM_TPDPOPProcTypeItemSub). serviceSeq 2003047 override.
      {
        sp: 'evdm_SPDProcTypeSubCheck_POP',
        input: 'original',
        serviceSeq: 2003047,
      },
      {
        sp: 'evdm_SPDProcTypeSubSave_POP',
        input: 'previous',
        serviceSeq: 2003047,
      },
    ],
  },
  // execWriteChain은 chainDataBlocks로 봉투블록 해석(chainPipeline.dataBlock를 스레드하지 않음) → 반드시 일치 설정.
  chainDataBlocks: {
    saveMaster: 'DataBlock1',
    saveItem: 'DataBlock2',
    saveSub: 'DataBlock2',
  },
  // 선언형 ORDERED 3-체인 + 2단계 키스레딩(스펙 §4.1·§4.2).
  //  saveMaster: 채번 ProcTypeSeq(WorkingTag='A') scalar export.
  //  saveItem:   ProcTypeSeq(int) 주입 + 출력행(채번 Serl echo — ItemCheck SP L434-440 실측) 캡처.
  //  saveSub:    saveItem 출력행을 자원 6컬럼으로 투영(Serl 이미 실림 = 피드포워드).
  chainPipeline: [
    {
      key: 'saveMaster',
      source: 'master',
      dataBlock: 'DataBlock1',
      exportKey: { field: 'ProcTypeSeq', scope: 'scalar' },
    },
    {
      key: 'saveItem',
      source: 'detail',
      dataBlock: 'DataBlock2',
      injectKeys: [{ field: 'ProcTypeSeq', from: 'saveMaster', type: 'int' }],
      exportRows: true,
    },
    {
      key: 'saveSub',
      source: {
        fromChainOutput: 'saveItem',
        project: [
          'ProcTypeSeq',
          'Serl',
          'BizUnit',
          'WC',
          'TimeUnit',
          'StdWorkTime',
        ],
      },
      dataBlock: 'DataBlock2',
    },
  ],
  writeGateEnvKey: 'POP_META_PROCTYPE_WRITE_ENABLED',
};
