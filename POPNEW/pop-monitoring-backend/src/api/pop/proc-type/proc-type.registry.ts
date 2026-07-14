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
  // 선언형 ORDERED 파이프라인 = saveMaster → saveItem (스펙 §4.1). ProcTypeSeq 키스레딩만 선언형.
  //  saveMaster: 채번 ProcTypeSeq(WorkingTag='A') scalar export.
  //  saveItem:   ProcTypeSeq(int) 주입. 출력행(채번 Serl echo — ItemCheck SP L434-440 실측)은 pipe.results로 회수.
  // ⚠ saveSub는 파이프라인에 넣지 않는다(Task 7 게이트 수정). 이유 2가지:
  //   ① fromChainOutput은 saveItem 출력의 D행까지 실어 → SubSave_POP INSERT(L51-55, Item 미검사)가
  //      전역 고아삭제로 지운 Sub를 즉시 재삽입 → detail-D 잔여 고아.
  //   ② source 0행이면 파이프라인이 체인을 스킵 → 마스터-D/전량-D 시 SubSave 전역 고아삭제가 안 돎.
  //   → saveSub는 서비스가 (D행 제외 투영 + 빈 경우 Serl=0 센티넬)로 직접 reconcile 호출(proc-type.service.ts).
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
    },
  ],
  writeGateEnvKey: 'POP_META_PROCTYPE_WRITE_ENABLED',
};
