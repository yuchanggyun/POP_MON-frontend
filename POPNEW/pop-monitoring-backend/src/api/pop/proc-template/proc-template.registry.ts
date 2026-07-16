import { MetaCrudRegistry } from '../meta-crud/meta-crud.types';

/**
 * POP 공정템플릿등록_evdm (2003579) — docs/pop-meta-crud/2026-07-15-proc-template-spec.md
 * 2-tier 마스터-디테일: 마스터(EVDM_TPDPOPTemplate, TemplateSeq 채번) →
 *   Item(EVDM_TPDPOPTemplateItem, 부모 TemplateSeq int, Serl = MAX+DataSeq 채번).
 * ★ config 저장 체인 6-SP 중 뒤 2개(evdm_SPDProcTypeSubCheck_POP/SubSave_POP, serviceSeq 2003047)는
 *   화면4 클론 잔재 — 배제한다(recon §1 Tier3). 템플릿엔 Sub 테이블이 없고(EVDM_TPDPOPTemplateItemSub
 *   OBJECT_ID NULL), 그 SP들은 화면4의 EVDM_TPDPOPProcTypeItemSub를 대상으로 하므로 실행 시
 *   NULL-자원 쓰레기행 INSERT + 크로스테이블 고아삭제 부작용. 웹 체인 = 4SP(2체인)뿐.
 */
export const PROC_TEMPLATE_REGISTRY: MetaCrudRegistry = {
  screenKey: 'procTemplate',
  pgmSeq: 2003579,
  defaultServiceSeq: 2003084, // 마스터·Item 공통
  queries: {
    masterList: { sp: 'evdm_SPDPOPProcTemplateQuery', dataBlock: 'DataBlock1' },
    // 디테일 드릴 — config actions 미포함(Lua 소싱) → 수동 배선. 입력 DataBlock1(TemplateSeq 필터).
    detailList: {
      sp: 'evdm_SPDPOPProcTemplateItemQuery',
      dataBlock: 'DataBlock1',
    },
  },
  chains: {
    saveMaster: [
      { sp: 'evdm_SPDPOPProcTemplateCheck', input: 'original' },
      { sp: 'evdm_SPDPOPProcTemplateSave', input: 'previous' },
    ],
    saveItem: [
      { sp: 'evdm_SPDPOPProcTemplateItemCheck', input: 'original' },
      { sp: 'evdm_SPDPOPProcTemplateItemSave', input: 'previous' },
    ],
  },
  // execWriteChain이 봉투블록을 해석하는 유일한 소스(meta-crud.executor.ts:56) — 반드시 일치 설정.
  chainDataBlocks: { saveMaster: 'DataBlock1', saveItem: 'DataBlock2' },
  // 2체인 파이프라인: 마스터 채번 TemplateSeq(scalar) → Item 전 행에 int 스탬프(1단계 키스레딩).
  // exportRows/fromChainOutput/Serl 피드포워드는 미사용(Sub 소비자 없음).
  chainPipeline: [
    {
      key: 'saveMaster',
      source: 'master',
      exportKey: { field: 'TemplateSeq', scope: 'scalar' },
    },
    {
      key: 'saveItem',
      source: 'detail',
      injectKeys: [{ field: 'TemplateSeq', from: 'saveMaster', type: 'int' }],
    },
  ],
  writeGateEnvKey: 'POP_META_PROCTEMPLATE_WRITE_ENABLED',
};
