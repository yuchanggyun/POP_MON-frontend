import { MetaCrudRegistry } from '../../pop/meta-crud/meta-crud.types';

/**
 * 공정명등록 (제뉴인 원본, PgmSeq 3590 / FrmPDBaseProcess)
 * 스펙: vault W1-01-공정명등록-전환스펙.md
 *
 * 실측 근거(2026-07-28, .tmp/pd_baseprocess_recon*.py + 추출기 재현):
 *  - PgmSeq 3590 → outer ServiceSeq 3049 → 내부 위임 ProcessServiceSeq 3050
 *  - 3050.Method1 → _SPDBaseProcessQuery  (SqlScriptSeq 3178)
 *  - 3050.Method2 → _SPDBaseProcessSave   (SqlScriptSeq 3177)
 *  - 3050.Method3 → _SPDBaseProcessCheck  (SqlScriptSeq 3179)
 *  - 3049.Method2(저장) 실행순서: OrderSeq1 = Check → OrderSeq2 = Save
 *  - 재현(★앱 대상 DB 고정, 개발DB 금지):
 *      python ksystem_cli/scripts/extract_pd_screen.py --pgm-seq 3590 --route pd/base/process \n *        --out-json frontend/POPNEW/pop-monitoring-frontend/screen-config/pd-meta \n *        --out-lua docs/pd-web/lua-dump
 *    산출 JSON의 `_provenance`가 서버/DB를 증언한다(ERP-DB-MAIN / EVDMCommon).
 *    → screen-config/pd-meta/pd-base-process.json (액션/체인/Lua가 위와 일치)
 *
 * ★ defaultServiceSeq는 outer(3049)가 아니라 **inner 3050**을 쓴다.
 *   이 값은 `_SCAOpenXmlToTemp`가 `_TCAServiceDataBlockSQL(ServiceSeq, DataBlock)`에서
 *   봉투 스키마를 찾는 키다. SP를 실제로 소유한 서비스가 inner이므로 inner가 정답이며,
 *   POP 선례도 동일하다(화면3: outer 2003117 → registry는 inner 2003115 사용).
 *   ※ 3590의 경우 3049/3050의 DataBlock1 스키마 SQL이 바이트 단위로 동일해 3049로도
 *     우연히 동작하지만(md5 일치 실측), 우연에 기대지 않는다. POP 2003115/2003117은 실제로 다르다.
 *   ※ 조회 SP(_SPDBaseProcessQuery)는 @ServiceSeq를 쓰지 않으므로 조회 테스트로는
 *     이 값의 오류가 드러나지 않는다 — 쓰기 경로에서만 영향.
 *
 * POP판(2003570)과의 차이: 원본은 디테일 그리드(SS2) 자체가 없는 단일 그리드 화면.
 * → detailList/saveDetail/chainPipeline 전부 불필요.
 *
 * ⚠ **"순수 축약"이 아니다** (QA R01 #10 → R02-13 정정).
 *   디테일 그리드가 없다는 뜻일 뿐, 원본 대비 **미전환 4건**이 있다.
 *   이 주석만 읽고 "축약일 뿐 누락 없음"으로 판단하면 안 된다:
 *
 *   | 원본 기능 | 상태 | 사유 |
 *   |---|---|---|
 *   | `akFileUpload` 파일첨부 | 미전환 | 원본 ERP도 `_TCAAttachFileConst`에 Const 30 구성이 없어 동작 불가. 재현 대상 자체가 없음(사장 승인 2026-07-28) |
 *   | Lua 3건(AKFileUpDown/Compleate/DelFile) | 미전환 | 전부 파일첨부 전용 |
 *   | `btnDelFile` 버튼셀(cellType 5) | 미전환 | 파일첨부 전용 |
 *   | `시트삭제` 이벤트 | 미전환 | 저장 체인과 동일 SP라 save의 D 태그로 커버되나 **별도 이벤트로는 노출 안 함** |
 *
 *   추출기 JSON에는 위가 전부 남아 있다(`actions[2].event='시트삭제'`, `lua[]` 3건,
 *   `grids[0].columns[5].dataField='btnDelFile'`). 드리프트 테스트가 이 격차를 명시적으로 단언한다.
 */
export const PD_BASE_PROCESS_REGISTRY: MetaCrudRegistry = {
  screenKey: 'pdBaseProcess',
  pgmSeq: 3590,
  defaultServiceSeq: 3050,
  queries: {
    masterList: { sp: '_SPDBaseProcessQuery', dataBlock: 'DataBlock1' },
  },
  chains: {
    saveMaster: [
      { sp: '_SPDBaseProcessCheck', input: 'original' },
      { sp: '_SPDBaseProcessSave', input: 'previous' },
    ],
  },
  chainDataBlocks: { saveMaster: 'DataBlock1' },
  writeGateEnvKey: 'PD_BASEPROC_WRITE_ENABLED',
};

/**
 * 삭제가드 대상 테이블 (_TCOMCodeDeleteCheck WHERE TableName='_TPDBaseProcess' AND IsCheck='1')
 * 실측 22건 전부 활성 (2026-07-28).
 *
 * ★ 아래 수치는 **운영 DB(ERP-DB-MAIN / EVDM) 실측**이다 (QA R02-3 정정).
 *   최초 기재값(699/619/80)은 개발 DB(ERP-DEV/EVDMDEV)에서 측정한 것이라 틀렸다.
 *   앱이 붙는 DB에서 재지 않으면 수치는 아무 의미가 없다.
 *
 * CompanySeq=1 기준(웹 executor가 CompanySeq를 1로 고정):
 *   전체 1,325건 중 **1,109건(83.7%) 삭제 차단**, 삭제 가능 216건.
 * ※ 전사 합계(1,565건)가 아니라 회사별로 봐야 한다 — 가드 SP가 `B.CompanySeq`로 스코프를 건다.
 *   _TPDBaseProcess는 CompanySeq 1(1,325) / 5(210) / 6(30)로 나뉘고 ProcSeq는 회사 간 중복된다.
 *
 * → 조회 응답에 IsDeletable을 실어 UI가 행 단위로 삭제를 막는다(스펙 §8.3).
 * 참조 0건 테이블도 목록에 남긴다: 운영 중 데이터가 생기면 가드가 자동으로 살아난다.
 */
export const PD_BASE_PROCESS_DELETE_GUARD_TABLES: readonly string[] = [
  '_TPDBaseItemProcMethod',
  '_TPDMMOutGood',
  '_TPDMMOutReqGood',
  '_TPDMPSWorkOrder',
  '_TPDMRPWorkOrder',
  '_TPDOSPDelvInItem',
  '_TPDOSPDelvItem',
  '_TPDOSPPOItem',
  '_TPDOSPPriceItem',
  '_TPDPPMonthOSPPlanItem',
  '_TPDProcTypeItem',
  '_TPDQAProcQcTitle',
  '_TPDROUItemProc',
  '_TPDROUItemProcMat',
  '_TPDROUItemProcMatAdd',
  '_TPDROUItemProcWC',
  '_TPDROUItemProcWCEquip',
  '_TPDSFCAssyStock',
  '_TPDSFCMatinput',
  '_TPDSFCOutsourcingCostItem',
  '_TPDSFCWorkOrder',
  '_TPDSFCWorkReport',
];
