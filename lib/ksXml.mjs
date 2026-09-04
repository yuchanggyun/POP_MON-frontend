// frontend/lib/ksXml.mjs
// K-System 표준 조회 SP 호출용 XML 봉투 유틸. READ-ONLY — SP_WHITELIST 외 EXEC 불가.
// 봉투 규격(2026-07-06 .206 실측): element-centric(xmlFlags=2),
//   EXEC <sp> @xmlDocument, @xmlFlags=2, @ServiceSeq, @WorkingTag='Q',
//        @CompanySeq=1, @LanguageSeq=1, @UserSeq=0, @PgmSeq=2003435
import { sql } from './db.mjs';

const PGM_SEQ = 2003435; // FrmPDGroupStructureQMergeOne_evdm (BOMHub조회-호기별)

/** 조회 전용 SP 화이트리스트 — 2026-07-06 .206 소스 전수검사(실테이블 DML 0건) 통과분만 등록 */
// 2026-07-06 웹 전용 _WEB SP로 교체 (원본 복사+튜닝, 동등성 전컬럼 검증 완료 — 원본 SP는 불변)
// 2026-07-07 BOMHub MRP(/bom-hub-mrp) 6종 추가 — 중첩 SP 포함 실테이블 DML 0건 재검증 (docs/erp-mrp-web/probes/agent1·3)
export const SP_WHITELIST = {
  Evdm_SPDSpecMQuery_WEB: { serviceSeq: 2002727, block: 'DataBlock1' },
  // /spec-bom-list 사양BOM조회_EVDM(2003268) 디테일 — ★ 원본 SP 를 그대로 호출한다(_WEB 사본 없음).
  //   사본이 불필요한 이유(probe §7):
  //     ① 전 사양구조 61건 전수 실행 최대 713ms / 1.86MB → TOP N 절단이 필요 없다.
  //     ② 셀이 (RowIDX, ColIDX) **좌표로 배치**되므로 반환 순서가 화면에 영향을 주지 않는다.
  //        (2003774 는 행 순서가 곧 표시 순서라 사본에 ORDER BY 5키를 넣어야 했다 — 여기는 정반대다.
  //         셀 결과셋은 3회 실행 시 순서가 매번 다르지만 집합은 동일하고, 화면은 좌표로 그린다.)
  //   READ-ONLY 확정: 실테이블 DML 0건(정적) + 라이브 canary 4테이블 delta 0 (probe §5.1).
  //   ⚠ 결과셋이 **3개**다(열정의 / 행정의 / 셀값). execQuerySp(단일)로 부르면 열 정의만 받고
  //     데이터를 통째로 놓친다 — 반드시 execQuerySpAllRecordsets 를 쓸 것.
  //   근거: docs/bomhub-basic-web/probes/screen_2003268.md §4.4·§5·§6.1
  EVDM_SPDSpecOrderInfoItemListAll: { serviceSeq: 2002737, block: 'DataBlock1', pgmSeq: 2003268 },
  // /ebom-summary Summarized 설계BOM조회_evdm(2003393) — ★ 원본 SP 를 그대로 호출한다(_WEB 사본 없음).
  //   운영 실측(probe §D): 최악 3.9초 / 정렬 결정적(3회 순서 불일치 0) / 조건 비워도 최대 7행.
  //   → TOP N 절단·ORDER BY 사본·좁힘 가드 **전부 불필요**. 2003774 의 방어를 복사하면 과잉이다.
  //   ⚠ 개발 DB 에서는 같은 SP 가 **10분을 넘겼다**. 운영이 진실이다(사장 지시: 데이터는 운영 기준).
  //   READ-ONLY 확정: DML 대상 전부 임시테이블 + 라이브 canary 4테이블 delta 0 (probe §D-5).
  //   소유권 체이닝 확인: 중첩 4종(EVDM_SPDEBOMSpread/_SPDBOMSpread/_SCOMEnv/_SLGGetInOutStock)
  //     EXECUTE=0 인데 정상 실행 → 최상위 1건만 GRANT 하면 된다.
  //   근거: docs/bomhub-basic-web/probes/screen_2003393.md §B·§D·§E
  evdm_SPDSummarizedEBOMQuery: { serviceSeq: 2002876, block: 'DataBlock2', pgmSeq: 2003393 },
  // /ebom-summary-plm3 Summarized 설계BOM조회PLM3th_evdm(2003548) — 위 1세대의 3세대 판.
  //   운영 실측: 최악 **1,504ms / 272행**(1세대 3.9초/2,470행보다 가볍다), 정렬 결정적(3회 불일치 0),
  //   canary 4테이블 delta 0. → 사본 SP·좁힘 가드 **불필요**, 타임아웃만.
  //   ⚠ 1세대와 **BizUnit 매핑이 다르다**(10개 vs 12개 — 17·33 없음). 같은 기능이라고 같다고 보면
  //     그 두 사업부문에서 조용히 0행이 된다. lib/ebomSummary.mjs 의 EBOM_GEN3 참조.
  //   ⚠ 개발본은 없는 컬럼(FigNo.ModelSeq)을 참조해 실행 즉시 Msg 207 로 죽는다 — 개발 실행 불가.
  //   근거: docs/bomhub-basic-web/probes/screen_2003548.md
  evdm_SPDSummarizedEBOM3thQuery: { serviceSeq: 2002876, block: 'DataBlock2', pgmSeq: 2003548 },
  // /pbom-weekly 자재정보주간조회_EVDM(2003637) — ★ 20화면 중 2003774 다음으로 무겁다.
  //   운영 실측: 하루 16,468행/4.6초 · 10일 87,538/6.1초 · **31일 233,817행/9.6초**
  //             BU1 하루는 **0행인데 5.5초** ← 결과 크기와 무관하게 무겁다(TOP N 무의미).
  //   🔴 최종 SELECT 에 **ORDER BY 가 없다** → 2회 실행 시 16,468행 중 15,136행(91.9%) 위치 변동.
  //      2003774 와 달리 **원본에 순서 의도가 없으므로** 사본 SP 대신 앱 계층에서 결정적 정렬을 부과한다
  //      (lib/pbomWeekly.mjs SORT_KEYS). 절단이 매번 다른 행을 자르는 것을 막기 위함.
  //   READ-ONLY: 운영본은 `UPDATE … FROM #PODate_Result`(임시)뿐, canary 3테이블 delta 0.
  //   🔴🔴 **개발본은 `FROM evdm_TPDSpecBomOrderBuyReq`(실테이블)를 UPDATE 한다.**
  //        개발 DB 에서 이 SP 를 EXEC 하면 개발 실데이터가 바뀐다 — 절대 실행하지 말 것.
  //   근거: docs/bomhub-basic-web/probes/screen_2003637.md (조사 K개발3 / 운영실측 K개발1)
  evdm_SPDPBOMWeeklyQuery: { serviceSeq: 2002876, block: 'DataBlock2', pgmSeq: 2003637 },
  // /bom-hub-progress BOMHub 진행현황_EVDM(2003568) — ★ 탭 2개 화면이라 SP 도 2개다.
  //   원본 Lua 가 탭 인덱스로 분기해 호출한다(이벤트는 1개뿐 — 직접 연결만 보면 오판한다).
  //   ⚠ **SpecSeq 가 필수**다. SP WHERE 절이 `AND a.SpecSeq = @SpecSeq` 로 **0 을 허용하지 않는다**
  //     (바로 윗줄 @ModelSeq 는 `(=0 OR ...)` 분기가 있는데 여기만 없다 — 원본의 비대칭).
  //     SpecSeq=0 을 보내면 항상 0행이라 "데이터 없음"으로 오해하게 된다.
  //   ⚠ EndYN 은 '0'/'1' 필수. '' 를 보내면 조건이 양쪽 다 거짓이 되어 0행.
  //   운영 실측: 180~307행 / 0.27~1.7초. 단 BU1/SpecSeq=2002055 만 12.6초(원인 미측정).
  //   READ-ONLY: 운영본 실테이블 DML 0건 + canary 3테이블 delta 0.
  //   근거: docs/bomhub-basic-web/probes/screen_2003568.md
  EVDM_SPDSpecOrderInfoProgressQuery: { serviceSeq: 2002728, block: 'DataBlock3', pgmSeq: 2003568 },
  // Tab2 는 **희소행렬 3결과셋**(열정의/행정의/셀값) — 2003268 과 같은 구조.
  // execQuerySp(단일)로 부르면 열 정의만 받고 금액을 통째로 놓친다 → execQuerySpAllRecordsets 필수.
  EVDM_SPDSpecOrderInfPriceSUMQuery: { serviceSeq: 2002728, block: 'DataBlock3', pgmSeq: 2003568 },
  EVDM_SPDSpecOrderInfoQuery_WEB: { serviceSeq: 2002728, block: 'DataBlock2' },
  evdm_SPDPBOMALLQuery_WEB: { serviceSeq: 2002876, block: 'DataBlock2' },
  // /bom-hub-query 클램프 사업부 — 원본(EVDM_SPDGroupStructureClampPbomQuery) write 블록 제거 후 배포·검증분.
  // read-only 확정: canary A(evdm_TPDSpecBomOrderBuyReq) delta 0 x5 EXEC, 73컬럼/266행 실측.
  // 근거: docs/superpowers/specs/_discovery/2026-07-27-clamp-web-deploy-verify.log
  EVDM_SPDGroupStructureClampPbomQuery_WEB: { serviceSeq: 2002876, block: 'DataBlock2' },
  // /bom-hub-query 일반 사업부 — 원본(evdm_SPDSummarizedEBOMPBOMQuery) write 블록 제거 후 배포·검증분.
  // read-only 확정: canary A(evdm_TPDSpecBomOrderBuyReq) delta 0 x13 EXEC, 73컬럼/최대 8,357행 실측.
  // 근거: docs/superpowers/specs/_discovery/2026-07-28-general-web-deploy-verify.log
  evdm_SPDSummarizedEBOMPBOMQuery_WEB: { serviceSeq: 2002876, block: 'DataBlock2' },
  // buyreq(일괄품의, 2003497) 자재생산BOM 집계 — 원본 읽기전용 검증(probe §5)·이미 ORDER BY(§1.3). _WEB 불요.
  evdm_SPDPBOMChkQuery: { serviceSeq: 2002876, block: 'DataBlock2', pgmSeq: 2003497 },
  EVDM_SPDBomHubMRPQuery: { serviceSeq: 2003182, block: 'DataBlock1', pgmSeq: 2003695 },
  EVDM_SPDBomHubMRPItemQuery: { serviceSeq: 2003182, block: 'DataBlock2', pgmSeq: 2003695 },
  EVDM_SPDBomHubMRPItemPODateQuery: { serviceSeq: 2003182, block: 'DataBlock2', pgmSeq: 2003695 },
  EVDM_SPDBomHubMRPItemDetailQuery: { serviceSeq: 2003182, block: 'DataBlock2', pgmSeq: 2003695 },
  EVDM_SDAItemRevStkQtyQuery: { serviceSeq: 2002876, block: 'DataBlock2', pgmSeq: 2003700 },
  EVDM_SDAItemWHStkQtyQuery: { serviceSeq: 2003182, block: 'DataBlock2', pgmSeq: 2003706 },
  // /bom-hub-mrp-sim(2003695) 호기 다중선택 MRP 시뮬레이션 — 신규 조회전용 SP(원본3종 합본, DML0), 동등성 게이트 PASS (docs/erp-mrp-web/sim-sp)
  EVDM_SPDBomHubMRPSimulate_WEB: { serviceSeq: 0, block: 'DataBlock2', pgmSeq: 0 },
  // v2: @CalcMode(1=총소요/2=진행반영) 추가 — Task1~2 .206·사본 배포 완료
  EVDM_SPDBomHubMRPSimulateV2_WEB: { serviceSeq: 0, block: 'DataBlock2', pgmSeq: 0 },
  // pu-poreq(구매요청 점프+단건조회) — probe screen_1125_poreq.md §1/§3 근거, 읽기전용 검증분(실테이블 DML 0건)
  evdm_SPDPBOMJumpQuery: { serviceSeq: 2002876, block: 'DataBlock2', pgmSeq: 2003497 },
  _SPUORDPOReqQuery: { serviceSeq: 2357, block: 'DataBlock1', pgmSeq: 1125 },
  _SPUORDPOReqItemQuery: { serviceSeq: 2357, block: 'DataBlock2', pgmSeq: 1125 },
  // sl-invoice(거래명세서 점프+사전통제) — probe screen_2002821_invoice.md §1.2 + invoice_206_contract.md §6 근거, 읽기전용 검증분(실테이블 DML 0건)
  evdm_SPDPBOMInvoiceItemJumpQuery: { serviceSeq: 2002876, block: 'DataBlock2', pgmSeq: 2003497 },
  // sl-invoice 사전통제 2종(여신한도/최저단가) — invoice_206_contract.md §5.1~§5.4 실테이블 DML 0건 확정(전이 호출 _SCOMProgressTracking 포함, 동적SQL 리터럴도 #temp 대상만)
  _SSLCustCreditLimitCheck: { serviceSeq: 39, block: 'DataBlock1', pgmSeq: 2002821 },
  _SSLItemMinPriceCheck: { serviceSeq: 5640, block: 'DataBlock2', pgmSeq: 2002821 },
  // sl-invoice 단건조회 3종 — probe screen_2002821_invoice.md §3 + invoice_206_contract.md §9(T2b, 2026-07-16 .206 DML-0 감사) 근거.
  // T2가 판정보류(브리프 금지조항)했던 것을 T2b가 해소: 3종 전부 실테이블 DML 0건(전이호출 _SCAOpenXmlToTemp/_SCAOpenXmlToTempXML까지 동적SQL 리터럴 #temp 대상만 확인), 블록 실측이 §3과 일치.
  _SSLInvoiceQuery: { serviceSeq: 2328, block: 'DataBlock1', pgmSeq: 2002821 },
  _SSLInvoiceItemQuery: { serviceSeq: 2328, block: 'DataBlock2', pgmSeq: 2002821 },
  _SCOMSourceDailyQuery: { serviceSeq: 3181, block: 'DataBlock1', pgmSeq: 2002821 },
  // SCM 파일럿(협력사) 3종 — docs/scm-web/probes/pilot_contracts.md §3 DML-0 전수감사(중첩 EXEC 포함) 통과분.
  // CustSeq 스코핑은 lib/scm/scope.mjs 강제 주입 경유(스펙 §4) — API가 직접 CustSeq를 넣지 말 것.
  EVDM_SPUDealStatementQuery: { serviceSeq: 2000976, block: 'DataBlock1', pgmSeq: 2000955 },
  _SPDSFCWorkReportQuery: { serviceSeq: 2909, block: 'DataBlock1', pgmSeq: 1016 },
  // scm-p1b-task-3: SFC 작업지시 조회 — docs/scm-web/probes/osp_orders_contract.md Query 스텝 실측
  evdm_SSCMSFCWorkOrderQuery: { serviceSeq: 2000124, block: 'DataBlock1', pgmSeq: 2000080 },
  // scm-wr1-task-2: 실적등록 자재소요조회(1종) — docs/scm-web/probes/wr_contract.md §3/§6 DML-0 전수감사(정규식 오탐 4건 수동 재검증) 통과분.
  // CustSeq 미출력이라 enforceCustScope 후행 적용 금지 — 소유 검증은 선행 SP(evdm_SSCMSFCWorkOrderQuery) 결과로 완료된 상태에서만 EXEC.
  _SPDSFCWorkReportMatQuery: { serviceSeq: 2909, block: 'DataBlock2', pgmSeq: 2002609 },
  // scm-orders: 수주조회(협력사) 2000937 조회 — docs/scm-web/probes/orders_contract.md §3 DML-0 전수감사 통과
  // (정적 플래그 5건은 전건 `UPDATE A … FROM #temp AS A` 별칭 오탐으로 확정, 중첩 _SCOMProgressTracking은 P1 감사 상속).
  // SP의 CustSeq 필터는 런타임 유효(§4-2)하나 값 출처가 봉투 = 클라이언트 신뢰 구조라,
  // CustSeq는 lib/scm/scope.mjs 강제 주입 경유만 — API가 직접 넣지 말 것.
  EVDM_SPUORDPOListDQuery: { serviceSeq: 2000954, block: 'DataBlock1', pgmSeq: 2000937 },
  // scm-serial-list: 거래명세서 SerialNo 조회 2003134 — 원본 EVDM_SPUDealStatementFSCMSerialList의
  // 웹 전용 사본(docs/scm-web/web-sp/EVDM_SPUDealStatementFSCMSerialList_WEB.sql, .206 배포 2026-07-27).
  // 원본은 WHERE에서 B.CustSeq로 필터하면서 결과에는 CustSeq를 내보내지 않아 enforceCustScope가
  // 행의 소속을 검증할 수단이 없다 → 사본에 출력 1컬럼만 추가(로직 동일, 동등성 5케이스 8컬럼 전행 일치).
  // 근거: docs/scm-web/probes/serial_list_contract.md §2·§5 / 원복: DROP PROCEDURE …_WEB
  EVDM_SPUDealStatementFSCMSerialList_WEB: { serviceSeq: 2002577, block: 'DataBlock1', pgmSeq: 2003134 },
  // scm-order-status: 수주진행현황(협력사) 2001358 — svc2000954.m4 직결SP형.
  // DML-0 전수감사 통과(rest6_screens_survey.md §2, 중첩 _SCOMProgressTracking은 P1 감사 상속).
  // 스코핑 A형(봉투 신뢰) + CustSeq 출력 있음 → enforceCustScope 그대로 적용.
  EVDM_SSLOrderRegQuery: { serviceSeq: 2000954, block: 'DataBlock1', pgmSeq: 2001358 },
  // scm-osp-service-fees: 외주용역비 전표 현황(SCM) 2002726 — 원본 EVDM_SPDSFCOutsourcingListQuery의
  // 웹 전용 사본(docs/scm-web/web-sp/EVDM_SPDSFCOutsourcingListQuery_WEB.sql, .206 배포 2026-07-28).
  // 원본은 @UserSeq→_TDAEmpOutContract로 @LoginCustSeq를 서버측 산정해 외부사용자를 강제하지만
  // 결과에 거래처 Seq를 안 내보내 enforceCustScope가 검증 불가 → 사본에 CustSeq 출력 1컬럼만 추가.
  // ★@UserSeq 세션 전달이 기능의 전제(0이면 SP가 0행). 근거: osp_service_fees_contract.md
  EVDM_SPDSFCOutsourcingListQuery_WEB: { serviceSeq: 2000318, block: 'DataBlock1', pgmSeq: 2002726 },
  // scm-sales-ledger: 매출장(협력사) 2001277 — svc2001711.m1 직결SP형.
  // DML-0 전수감사 통과(rest6_screens_survey.md §2, 중첩 _SCOMSourceTracking은 P1 감사 상속).
  // 스코핑 A형 + CustSeq 출력 있음 → enforceCustScope 그대로. 봉투 20필드는 육안 판독 확정.
  EVDM_SPUDelvInItemListQuery: { serviceSeq: 2001711, block: 'DataBlock1', pgmSeq: 2001277 },
  // scm-purchase-ledger: 매입장(협력사) 2001278 — svc2001710.m1 직결SP형. DML-0 통과(rest6 §2).
  // ★원본 SP는 외주계약형 협력사(803계정)를 스코핑하지 못한다 — `IF _TCAUser.CustSeq<>0`
  //   조건이라 직결형 1계정만 보호되고 나머지는 봉투값이 그대로 쓰인다(전사 노출 실증,
  //   purchase_ledger_contract.md §3). 웹은 scope 강제주입+enforceCustScope로 방어한다.
  // ★IsDelvCfm은 '0' 고정 필수 — 빈값이면 SP가 조용히 0행(§2).
  EVDM_SSLInvoiceItemInfoQuery: { serviceSeq: 2001710, block: 'DataBlock1', pgmSeq: 2001278 },
  // scm-exam-plan-reg: 출장검사계획등록(2000061) 수주 후보 조회 — svc2000089.m1 직결SP형.
  // read-only 확정: 실테이블 DML 0건·동적SQL 0·중첩은 sp_xml_preparedocument 뿐.
  // ★EXECUTE 권한이 없어 막혔던 SP다 — 2026-07-29 evdm_ro 에 GRANT 완료
  //   (docs/DB-EXECUTE-GRANT-CONTRACT.md §4). 쓰기 체인은 lib/scm/examReg.mjs.
  evdm_SPDTDYexamRegListQuery: { serviceSeq: 2000089, block: 'DataBlock1', pgmSeq: 2000061 },
  // scm-exam-plans: 출장검사계획등록현황(2002641) — svc2000089.m8 직결SP형. 같은 서비스의 다른 메서드.
  // read-only 확정(.206 원문 69줄 전문 판독): SELECT 1문·중첩은 sp_xml_preparedocument 뿐·동적SQL 0.
  // ★SP 에 거래처 필터가 아예 없다(WHERE L61~65) → 스코핑은 enforceCustScope 앱 필터 전담.
  // ★SP 에 ORDER BY ExamSeq,ExamSerl 가 있으므로 웹은 재정렬하지 않는다.
  evdm_SPDTDYexamPlanRegListQuery: { serviceSeq: 2000089, block: 'DataBlock1', pgmSeq: 2002641 },
  // scm-label-print: 라벨출력(2002696) svc2000259 — 거래명세서_SCM(InOutType=2000117012) 브랜치만 사용.
  // read-only 확정(.206 중첩 재귀 깊이4 + R8-a 별칭 역추적): 두 SP 모두 실테이블 DML 0건.
  //   · …Query      : 12개 InOutType 브랜치 SELECT. 출력에 거래처 식별자가 **없다**(CustSeq 본문 0회)
  //                   → enforceCustScope 적용 불가. 스코핑은 **소유 선검증**이 전담한다(labelPrint.mjs).
  //   · …LabelPrint : DB 를 읽지 않는 변환기(봉투를 _SCAOpenXmlToTemp 로 받아 Qty 만큼 CURSOR 복제).
  //                   ⚠단 하나의 DB 읽기 = `_TSLCustItem … CustSeq = 39403`(타이포스) **하드코딩 조인**
  //                   → JS 재구현 시 이 동작이 소리 없이 사라지므로 SP 호출을 유지한다.
  // ⛔ 같은 서비스의 EVDM_SPDLabelPrintOriginSave(m6 원산지저장)는 실테이블 쓰기라 등재하지 않는다.
  EVDM_SPDLabelPrintQuery: { serviceSeq: 2000259, block: 'DataBlock1', pgmSeq: 2002696 },
  EVDM_SPDLabelPrint: { serviceSeq: 2000259, block: 'DataBlock1', pgmSeq: 2002696 },
  // bomhub-query Phase1 Task1.1: CP 주조회 SP — Phase0 확정 read-only(전이폐포 6종 DML-0 + 라이브 delta-0 2회,
  // docs/superpowers/specs/_discovery/2026-07-26-bomhub-query-sp.md §CP). 클램프/일반은 web-copy/tbd라 미등록(원본 EXEC 금지).
  EVDM_SPDGroupStructure_CP_PBOMQuery: { serviceSeq: 2002876, block: 'DataBlock2' },
  // bomhub-query Phase4 Task4.1: 수주실적조회(클램프, 2003686) 주 그리드 SP — Phase0 Task0.4 확정 read-only
  // (전이폐포 4종 DML-0 + 라이브 delta-0 멱등3회, docs/superpowers/specs/_discovery/2026-07-26-bomhub-query-sp.md §수주실적조회).
  // 입력 DataBlock3(BizUnit/SpecSeq/FDate만 실소비). 출력은 정적 SQL 동적 크로스탭(#DynamicDataSet) — 컬럼은 런타임에 결정.
  EVDM_SPDSpecOrderInfoResult_AT: { serviceSeq: 2002728, block: 'DataBlock3' },
  // bomhub-basic W1: BOMHub 구매입고현황_EVDM(2003774) 주 그리드 SP.
  // 체인 실측(2026-07-28): _TCAPgmMethodItem(138005) → svc 2002876(131003 Data) m50 'DelvIn_Query'
  //   → _TCAServiceMethodScript 직결 → SqlScriptSeq 2004844 = evdm_SPDBomHubDelvInQuery.
  //   ※ 이 화면은 KWF 브리지가 없다(NO KWF). 131003 서비스는 ServiceMethodScript 직결이 정답 체인.
  // read-only 확정: 정의 전수검사 결과 DML 대상이 #Temp_Order/#OrderTracking/#PODate_Result(임시테이블)뿐 —
  //   `UPDATE P`도 `FROM #PODate_Result AS P` 별칭이라 실테이블 DML 0건.
  // 입력 DataBlock2 실소비 12필드(OPENXML WITH 실측): BizUnit/SpecSeq/ModelSeq/SerialNoFrom/SerialNoTo/
  //   SrartDate/EndDate/InOutCheckYN/PartYN/POYn/IsStop/PDYn
  //   ★ SrartDate 는 SP 원본의 오타 그대로가 계약이다(StartDate 아님) — 고치면 조건이 무시된다.
  // 근거: docs/bomhub-basic-web/probes/screen_2003774.md
  evdm_SPDBomHubDelvInQuery: { serviceSeq: 2002876, block: 'DataBlock2', pgmSeq: 2003774 },
  // ★ 웹 전용 사본 — 2026-07-28 사장 결재 `ap-ms44tinkxan`, 운영 .206 배포 완료(object_id 91725224).
  //   원본 대비 **최종 SELECT 1곳만** 변경(+64자):
  //     SELECT *  →  SELECT TOP 20000 *
  //     ORDER BY ItemNo  →  ORDER BY ItemNo, BomOrderSeq, BomOrderSerl, SpecSerl, ProdPlanSeq
  //   이유 ① 웹 ROW_CAP 은 방어가 아니었다 — 46.7만행을 전량 수신·정렬 후 잘라서 48.6초·9.9MB를 이미 소모.
  //        ② DB 콜레이션 Korean_Wansung_CI_AS 와 JS localeCompare('ko-KR')가 **27.1% 어긋나** 앱 정렬로는
  //           원본 순서를 재현할 수 없다. 정렬이 SQL에 있어야 TOP N 도 의미를 갖는다.
  //   동등성: SQL EXCEPT 양방향 6케이스 **전건 0** / 사본 3회 순서 재현 불일치 **0**
  //           (같은 조건에서 원본은 458~40,932행 이동 = 원본이 비결정적).
  //   ⚠ 원본 항목은 남겨둔다 — 동등성 재검증 시 대조군으로 필요하다.
  //   근거·롤백(DROP 1줄): docs/bomhub-basic-web/web-sp/DEPLOY.md
  evdm_SPDBomHubDelvInQuery_WEB: { serviceSeq: 2002876, block: 'DataBlock2', pgmSeq: 2003774 },
  // ── 자재관리>자재출고 조회 3화면 (2026-07-28, K개발4) ──────────────────────────
  // 체인 실측: _TCAPgmMethodItem(138005) → _TCAServiceMethodScript 직결(131003 Data 서비스). KWF 브리지 없음.
  //   5369 자재출고요청조회         → svc 4594 m1 '조회' (데이터-자재출고요청현황)
  //   1037 자재출고요청품목조회(생산) → svc 3027 m1 '조회' (데이터-자재출고요청품목현황)
  //   1039 자재출고조회(자재별)      → svc 3083 m1 '조회' (데이터-자재출고품목현황)
  // 입력 블록은 3종 모두 OPENXML '/ROOT/DataBlock1' 실측.
  // read-only 확정: 중첩 EXEC 재귀 전수감사 8개 SP(_SCOMSourceTracking/_SCOMProgressTracking/
  //   _SLGGetInOutStock/_SACGetAcctTerm 포함) 실테이블 DML 0건.
  //   `UPDATE A ... FROM #TPDMMOutReq AS A` / `UPDATE #MatOutReq` 는 전부 임시테이블 대상(별칭 오탐).
  // ★ 날짜는 NCHAR(8) 'YYYYMMDD' 고정. 빈 문자열이면 SP가 전기간으로 확장되므로 API에서 필수 검증한다.
  // 근거: docs/erp-matout-web/probes/matout_contract.md §2·§3
  _SPDMMOutReqListQuery: { serviceSeq: 4594, block: 'DataBlock1', pgmSeq: 5369 },
  _SPDMMOutReqItemListQuery: { serviceSeq: 3027, block: 'DataBlock1', pgmSeq: 1037 },
  _SPDMMOutProcItemListQuery: { serviceSeq: 3083, block: 'DataBlock1', pgmSeq: 1039 },
  // ── 자재출고 2차 전환 3종 (2026-07-29) ─────────────────────────────────────
  //   4013 자재출고조회(품목별)      → svc 3533 m1
  //   1036 자재출고요청품목조회(외주) → svc 2330 m1
  //   4544 작업지시별자재조회        → svc 4111 m1
  // 입력 블록은 3종 모두 OPENXML '/ROOT/DataBlock1' 실측(.206 원문).
  // read-only 확정: 중첩 EXEC 재귀 전수감사 — 실테이블 DML **0건 / 판정불가 0건**.
  //   폐포: 4013 = 자기 자신뿐(중첩 0) / 1036 = 4개(_SLGGetInOutStock·_SACGetAccTerm·_SCOMProgressTracking)
  //         4544 = 6개(위 + _SPDMMGetItemNeedQty·_SCOMEnv·_SCOMSourceTracking)
  //   감사는 R8-a 2단(쓰기 대상 이름 판정 + 별칭 역추적)으로 수행했다.
  //
  // ★ @PgmSeq 를 반드시 원화면 값으로 고정한다 — SP 내부 분기가 결과를 바꾼다:
  //   1036 은 `IF @PgmSeq = 5537`(접수자용: 로그인 사원 관리창고로 제한) 과
  //        `@PgmSeq = 7298`(판매 IsSale=1 경로) 분기를 갖는다. 1036 을 넘겨야 생산용 경로가 된다.
  //   5537 외주접수자 팝업은 _TCAPgm.LinkPgmSeq=1036 인 **파생 화면**이라 SP 가 같다(별도 등록 불요).
  //
  // ⚠ 4013 의 작업지시번호 조회조건 필드명은 `WorkOrderNo` 가 아니라 **`WorkOrderNo_Q`** 다(원문 실측).
  //    다른 이름으로 실으면 OPENXML 이 조용히 무시해 "걸었는데 안 걸리는" 상태가 된다.
  // ⚠ 4013·4544 SP 에는 **ORDER BY 가 없다.** 절단 전에 웹이 정렬을 확정해야 한다
  //    (lib/matOut.mjs FIELD_SPEC.sort). 1036 은 SP 내부 `ORDER BY M.OSPPONO` 가 있어 재정렬하지 않는다.
  // 근거: docs/erp-matout-web/probes/matout_contract_2nd.md
  _SPDMMOutProcItemGoodQuery: { serviceSeq: 3533, block: 'DataBlock1', pgmSeq: 4013 },
  _SPDOSPMatDelvReqListQuery: { serviceSeq: 2330, block: 'DataBlock1', pgmSeq: 1036 },
  _SPDSFCMatProgressListQuery: { serviceSeq: 4111, block: 'DataBlock1', pgmSeq: 4544 },
  // ── 자재출고요청입력(추가)_evdm (2002642) 조회 3종 — 화면 m2 체인 (2026-07-31) ──
  //   원화면 m2.4 (mi_svc 2000181/2) 의 ord1·2·3 이다. 저장(m3)과 **다른 서비스·블록**을 쓴다.
  //   ⚠ 블록이 계층마다 다르다: 헤더 DataBlock1 / 공정품 DataBlock2 / 자재 DataBlock3.
  //     한 블록으로 뭉치면 OPENXML 이 0행을 파싱해 «조회했는데 빈 화면»이 된다.
  //   ⚠ 자재 조회만 EVDM 서비스(2000182)다 — 표준 2988 로 부르면 SerialNo 확장이 안 나온다.
  //   read-only 확정: 중첩 EXEC 재귀 전수감사 — 폐포 1/3/6개 SP, 실테이블 DML **0건 / 판정불가 0건**.
  //   근거: docs/erp-matout-web/probes/matout_write_contract.md §7
  _SPDMMOutReqQuery: { serviceSeq: 2988, block: 'DataBlock1', pgmSeq: 2002642 },
  _SPDMMOutReqGoodQuery: { serviceSeq: 2988, block: 'DataBlock2', pgmSeq: 2002642 },
  evdm_SPDMMOutReqItemQuery: { serviceSeq: 2000182, block: 'DataBlock3', pgmSeq: 2002642 },
  // ── BOMHub PBOM출고요청 2화면 (W7, 2026-07-29, K개발3) ────────────────────────
  // 원화면: 2003664 FrmPDGroupStructurePBOMMatOut_evdm     (BOMHub조회-PBOM출고요청)
  //         2003699 FrmPDGroupStructurePBOMMatOut_CP_evdm  ((CP)PBOM출고요청)
  // 실측 근거: vault `15_W7-probe-PBOM출고요청2화면.md` (.206 / evdm_ro / SELECT only / 업무SP EXEC 0건)
  //
  // ★ 두 화면은 `_TCAPgmMethodItem` 64행 중 **3행만** 다른 쌍둥이다(MethodSeq 값만).
  //   SP명이 갈리므로 pgmSeq 를 SP별로 등재하는 것만으로 variant 분기가 성립한다
  //   — `execQuerySp` 가 meta.pgmSeq 를 쓰므로 호출측이 pgmSeq 를 넘길 필요가 없다.
  //
  // ★ @PgmSeq 는 단순 식별자가 아니라 **SP 로직 분기 키**다.
  //   `EVDM_SPDSpecOrderInfoQuery` 는 `IF @PgmSeq IN (2003519, 2003520)` 이면 DVStatus 3분기,
  //   그 외(=우리 화면)는 InOutCheckYN 분기를 탄다. 기존 `_WEB` 엔트리는 pgmSeq 미지정이라
  //   전역 폴백 2003435 가 들어가는데 2003519/2003520 이 아니므로 **ELSE 경로가 맞다**.
  //
  // read-only 확정 (probe §4 — 중첩 2~3단계 정적 분석, EXEC 미실시):
  //   DML 대상이 전부 #temp — #TMPPBOM/#TmpProcSpec/#POPTemplate/#POPProcTypeSeq_Result/
  //   #_TPDSFCWorkOrder/#TmpWorkOrderNo/#TMP_PROGRESSTABLE/#Temp_Order/#Temp_OutReqItem/#Result.
  //   `UPDATE A ... FROM #WorkOrder AS A` 는 별칭 오탐이 아니라 실제 #temp 대상(FROM 절 확인).
  //   중첩 `_SCOMProgressTracking`/`_SCAOpenXmlToTemp`/`_SCOMSourceDailyJumpQuery` 전부 #temp.
  //   3단계 `_SCOMProgGetRemainder`/`_SCOMNextProgInfo` 의 동적 테이블명 주입 지점도
  //   실인자가 '#SCOMSourceDailyJumpQuery' 하드코딩 리터럴이라 안전.
  //
  // ⚠ 이 SP들은 `sp_xml_preparedocument` 후 **`sp_xml_removedocument` 를 호출하지 않는다.**
  //   WinForms 는 배치 종료로 회수되지만 웹이 커넥션 풀을 재사용하면 MSXML 핸들 누수
  //   (-1072896760 계열) 가능 → 데이터 레이어에서 opts.timeoutMs 를 걸고, 장기적으로 커넥션 폐기 검토.
  //
  // ⚠ 성능(probe §6, 본문 분석. **실행시간 미측정 — EXEC 필요**):
  //   `_SCOMProgressTracking` 이 `_TCOMSourceDaily`(3,024만행)를 WHILE 루프로 반복 조인 → 최대 병목.
  //   반면 메인 SP 의 #TMPPBOM 좁힘은 BizUnit/SpecSeq/OrderInfoSeq 가 전부 `= @param`(0 허용 없음)이라
  //   하나라도 누락되면 0행이 되어 **안전**하다. 그래서 API 에서 이 3개를 필수로 강제한다.
  //   `_TCAPgm.Timeout=300초`(기본 30의 10배) — 설계자 스스로 무거운 화면임을 인정한 값.
  evdm_SPDGroupStructurePBOMMatOut_Query:    { serviceSeq: 2003169, block: 'DataBlock2', pgmSeq: 2003664 },
  evdm_SPDGroupStructurePBOMMatOut_CP_Query: { serviceSeq: 2003169, block: 'DataBlock2', pgmSeq: 2003699 },
  // SSNew2 더블클릭 → 출고요청이력(Sheet1) + 출고이력(Sheet2). 결과셋 2개라 execQuerySpAllRecordsets 사용.
  evdm_SPDGroupStructurePBOMMatOutTracking_Query: { serviceSeq: 2003169, block: 'DataBlock3', pgmSeq: 2003664 },
  // ── 화면6 자재생산BOM 원가조회_EVDM (2003496, W4) ─────────────────────────────
  // 🔴 이 화면은 **쓰기 화면**이다. 조회 경로 4메서드만 재현하고 저장·삭제는 웹에 올리지 않는다.
  //   재현: m1 Query / m2 SS1Query / m3=m13 PBOMQuery / m4 BomStSave(**이름과 달리 조회 70001**)
  //   ⛔ 절대 등재 금지 4종 — 실테이블 DML 보유:
  //      EVDM_SPDSpecOrderInfoItemQuery (…OrderInfoItem DELETE+INSERT — 이름이 Query 라 특히 위험)
  //      EVDM_SPDSpecOrderInfoSave · evdm_SPDPBOMProcSave · evdm_SPLMBOM_GroupStructure_PDBom_Save
  //   ★ 화이트리스트 등재가 **지금 유일한 게이트**다(웹 계정이 sysadmin 이라 DB 권한은 막지 않는다).
  //     등재 전 DML-0 감사 필수 — R8-a 2단 + 주석 제거 후. 근거: probes/screen_2003496.md
  //   m1/m2a 는 기존 `_WEB` 사본 재사용(원본과 헤더 주석·프로시저명만 다른 순수 복사본, 실측 대조).
  //   READ-ONLY 확정: 중첩 전개 포함 실테이블 쓰기 0건(2003496 감사 2026-07-29 16:25).
  //   ★ **쓰지 않는 SP 는 등재하지 않는다.** 화이트리스트가 유일한 게이트가 된 뒤로 등재 자체가 노출이다.
  //     m2b `EVDM_SPDSpecStructureQuery`(사양구조 트리 214행/15열) 와
  //     m4 `evdm_SPDSummarizedEBOMALLQuery`(53,024행/39열/8.1초) 는 **원본 3개 시트 어디에도
  //     바인딩되지 않는다**(sheet 161=m1 / 168=m2a / 1019=m3). 웹에 올리면 원본에 없는 기능을
  //     만드는 셈이라 재현 범위에서 제외했다. 필요해지면 그때 감사 결과와 함께 등재한다.
  //     ⚠ m4 를 나중에 쓰려면 **반드시 `execQuerySpArray`(서수 모드)** 로 불러라 —
  //       39열 중 5열이 **무명 컬럼**이라 객체 모드는 4열을 조용히 잃는다(실측 35 vs 39).
  //   입력 계약(실측): DataBlock2 5필드 `BizUnit·SpecSeq·ModelSeq·SerialNo·OrderInfoSeq`.
  //     ⚠ 필수 등치조건은 `BizUnit·SpecSeq·**OrderInfoSeq**` 다. ModelSeq/SerialNo 는 WHERE 에 없다.
  //       OrderInfoSeq 를 빠뜨리면 예외 없이 **조용한 0행**이 된다(실제로 겪음).
  //   실측: 1,972행 / 16열 / **8.3초** · 2회 실행 행 순서 동일(정렬 결정적, tie-breaker 불요).
  evdm_SPDPBOMALLGroupPBOMQuery: { serviceSeq: 2002876, block: 'DataBlock2', pgmSeq: 2003496 },
  // ── 화면2 BOMHub-파트북관리_EVDM (2003520, W5) ────────────────────────────────
  // 조회 전용 재현. 쓰기 3종(Save·FileSave·KWF Save)은 등재하지 않는다.
  //   🔴 `Evdm_SPDSpecBomPartBookSave`(UPDATE evdm_TPDSpecBomPartBook)
  //   🔴 `EVDM_TPDSpecBomPartBook_FileSave`(MERGE EVDM_TPDSpecBomPartBook_File)
  //
  // ★★ **블록명 함정 2건 — 그리드 정의를 그대로 쓰면 조용한 0행이다.**
  //   원본 Lua 가 `ChangeDataBlockName()` 으로 블록명을 바꿔 보내기 때문에
  //   **그리드의 DataBlock 과 SP 가 기대하는 블록이 다르다**. SP 원문 OPENXML 기준으로 맞춘다:
  //     PartBookQuery : 그리드 시트 1048 은 DataBlock2 인데 SP 는 **DataBlock1** 을 읽는다
  //     SubQuery      : 그리드 시트 1051 은 DataBlock3 인데 SP 는 **DataBlock2** 를 읽는다
  //   근거: probes/screen_2003520.md §4 + 운영 원문 OPENXML 재실측(2026-07-29 17:36)
  //
  // 입력 계약(실측) / 필수 등치조건:
  //   PartBookQuery  DataBlock1 {BizUnit, ModelSeq, SerialNo, OrderInfoSeq} — 필수 BizUnit·OrderInfoSeq
  //   FileQuery      DataBlock1 {BizUnit, OrderInfoSeq, SpecSeq}            — 필수 3키 전부
  //   SubQuery       DataBlock2 {BizUnit, ItemNo, FigNo}                    — 필수 3키 전부
  //     ⚠ SubQuery 의 `@ItemNo` 는 **상위품번(PARENT_PART_NO)** 에 매칭된다. 이름과 대상이 다르다.
  //
  // ★ 이 3종은 이 프로젝트에서 **처음으로 개발↔운영 본문이 완전히 동일**하다(4089/1789/1936자).
  //   따라서 개발서버(.71) 검증 결과가 운영에도 그대로 적용된다.
  // READ-ONLY 확정: R8-a 2단 감사 — 중첩 전개 포함 실테이블 쓰기 0건(2026-07-29 17:37).
  Evdm_SPDSpecBomPartBookQuery: { serviceSeq: 2003007, block: 'DataBlock1', pgmSeq: 2003520 },
  EVDM_TPDSpecBomPartBook_FileQuery: { serviceSeq: 2003007, block: 'DataBlock1', pgmSeq: 2003520 },
  Evdm_SPDSpecBomPartBookSubQuery: { serviceSeq: 2003007, block: 'DataBlock2', pgmSeq: 2003520 },
  // ── 화면5 BOMHub-생산BOM추가_EVDM (2003503, W6) ───────────────────────────────
  // 조회 전용 재현. 쓰기 `evdm_SPDPBOMAddSave`(INSERT+UPDATE evdm_TPDSpecBomOrderBuyReq)는 미등재.
  //
  // 🔴 **빈값 함정 — `POStatus` 를 안 보내면 예외 없이 0행이다.**
  //   SP 는 `@POStatus = ISNULL(POStatus, 0)` 으로 0 을 기본값으로 만드는데 분기는
  //   `(@POStatus = 2000279001 OR (@POStatus = 2000279002 AND …))` 뿐이라 0 은 어디에도 없다.
  //   `_TDAUMinor`(MajorSeq=2000279): 2000279001 선택안함(전체) / 2 구매요청 미진행 / 3 구매품의 미진행.
  //   ⚠ 이 화면은 컨트롤 DefaultValue 가 22개 전부 빈 문자다 — 기본값을 컨트롤에서 못 얻는다.
  //   실측: 플래그없음 0행/5.8초 → POStatus=2000279001 **6,703행 113컬럼 8.6초**.
  //
  // 입력 계약(실측): DataBlock2 10필드
  //   BizUnit, SpecSeq, ModelSeq, SerialNo, OrderInfoSeq, POYn, POStatus, IsStop, POchk, ProdPlanSeq
  //   필수 등치: BizUnit·SpecSeq·OrderInfoSeq (+ 하드필터 `ISNULL(A.ReleaseYn,'0')='1'`)
  //
  // ★ 원본과 `_WEB` 사본을 **둘 다** 등재한다 — 사본이 순수 복사본이 아니라 **성능 개조본**이라
  //   (인덱스 추가·일부 조인 제거) 출력이 다를 수 있다. 어느 쪽을 쓸지는 전셀 대조로 판정하며,
  //   대조 자체를 회귀 테스트로 상시 유지한다. 근거: probes/screen_W6_bom_structure_5.md §4·§4-1
  // READ-ONLY 확정: R8-a 2단 감사 — 원본·사본 각 6 SP 전개, 실테이블 쓰기 0건(2026-07-31 15:12).
  evdm_SPDPBOMALLQuery: { serviceSeq: 2002876, block: 'DataBlock2', pgmSeq: 2003503 },
  // m16 Copy — 행 드릴(추가대상 상세). DataBlock2 7필드, 필수 등치에 `BomOrderSeq` 포함.
  //   ServiceSeq/MethodSeq 는 `_TCAServiceMethodScript` 실측(2002876 / m15).
  evdm_SPDPBOMAddQuery: { serviceSeq: 2002876, block: 'DataBlock2', pgmSeq: 2003503 },
  // ── 화면10 BOMHub_사양옵션마스터 입력_EVDM (2003488, W3) ──────────────────────
  // 🔴 **INDEX 의 「반쪽·후순위」 분류는 이 화면에 한해 틀렸다.**
  //   체인 전수 재확인 결과(2026-07-31) **조회 4경로가 전부 READ-ONLY** 다:
  //     Query→Evdm_SPDSpecMQuery / SS1Query→EVDM_SPDSpecStructureQuery /
  //     SS2Query→EVDM_SPDSpecOrderInfoOptionMasterQuery / GetEbomQuery→evdm_SPDSummarizedEBOMQuery
  //   형제 화면 2003489·2003490 은 SS2Query 가 캐시 테이블을 DELETE+INSERT 하지만
  //   **2003488 만 그 경로가 없다.** 세 화면을 한 묶음으로 판정하면 이 화면을 놓친다.
  //   쓰기는 Save/Cut 계열(OptionMasterSave·SpecStructureSave·SpecOrderInfoSave)뿐 — 전부 미등재.
  //
  // ★★ 블록명 함정 — 그리드와 SP 가 다르다(원본 Lua 가 ChangeDataBlockName 으로 바꿔 보냄):
  //   SS1Query : 시트 967 = DataBlock3, SP 도 DataBlock3 (일치)
  //   SS2Query : 시트 973 = **DataBlock5** 인데 SP 는 **DataBlock3** 을 읽는다 ← 시트를 따르면 0행
  //
  // 입력 계약(실측):
  //   EVDM_SPDSpecStructureQuery            DataBlock3 {BizUnit, SpecSeq}  필수 둘 다
  //   EVDM_SPDSpecOrderInfoOptionMasterQuery DataBlock3 {SpecSeq, SpecSerl} 필수 둘 다
  //     ⚠ 이쪽은 봉투에 BizUnit 이 **없다** — SpecSeq+SpecSerl 로만 건다.
  // READ-ONLY 확정: 체인 전수 감사에서 실테이블 DML 0건(2026-07-31 15:35).
  EVDM_SPDSpecStructureQuery: { serviceSeq: 2002727, block: 'DataBlock3', pgmSeq: 2003488 },
  EVDM_SPDSpecOrderInfoOptionMasterQuery: { serviceSeq: 2002727, block: 'DataBlock3', pgmSeq: 2003488 },
  // ── 화면11(2003489)·화면9(2003490) 상위 그리드 — READ-ONLY 확정분 ────────────
  //   두 화면의 **최하위 상세(SS2Query)는 실테이블을 재적재**하므로 DEV_ONLY 로 분리했다.
  //   여기 있는 것은 상위 모델 목록뿐이며 운영에서도 안전하다.
  //   입력: 둘 다 DataBlock2 {BizUnit, SpecSeq}
  EVDM_SPDSpecOrderInfoModelLstQuery: { serviceSeq: 2002728, block: 'DataBlock2', pgmSeq: 2003489 },
  EVDM_SPDSpecOrderInfoOptionModelQuery: { serviceSeq: 2002728, block: 'DataBlock2', pgmSeq: 2003490 },

  // ── 화면8 BOMHub-담당자별구매진행상황조회_EVDM (2003638, W3) ───────────────────
  // ⛔ **원본은 쓰기 화면이다.** Event 19「구매중단」→ `evdm_SPDPBOMEmpBuyStatusSave`
  //    (UPDATE evdm_TPDSpecBomOrderBuyReq 의 IsStop·IsStopRemark 2컬럼).
  //    **그 Save SP 는 등재하지 않는다** — 쓰기 게이트 설계·승인 전까지 호출 경로 자체를 만들지 않는다.
  //    참고: m2 `Save` 는 이벤트·Lua 어디서도 도달 불가 + ServiceSeq=0 이라 SP 도 없다(재현 대상 아님).
  //
  // 🔴🔴 개발본을 절대 EXEC 하지 마라 — 운영본과 다르다(2건째 사례)
  //    운영 `UPDATE P … FROM #PODate_Result`(임시)  /  개발 `… FROM evdm_TPDSpecBomOrderBuyReq`(실테이블)
  //    개발 DB 에서 이 조회 SP 를 실행하면 개발 실데이터가 바뀐다. 2003637 과 같은 계열·같은 테이블.
  //
  // 🔴 **빈값 함정 3종 — 플래그마다 규칙이 다르다.** 뭉뚱그리면 틀린다(SP 원문 실측):
  //    InOutCheckYN  `@X='0' OR (@X='1' AND ISNULL(DvDate,'')='')`  → `''` 면 **양쪽 다 거짓 = 0행**
  //    POchk         `(@POchk='0' AND …) OR (@POchk='1' AND …)`     → `''` 면 **0행**. 원본 저장값이 `''` 다
  //    POStatus      6개 코드 등호 비교만 존재                        → **0 이면 0행**. 기본은 `2000279001`(선택안함)
  //    POYn / IsStop `@X='0' OR <조건>`                              → `''` 무해(`'1'` 과 동일 동작)
  //    ⇒ 웹은 4개 플래그를 **'0'/'1' 로 명시 전송**하고 POStatus 는 2000279001 이상을 보낸다.
  //
  // 입력 계약(운영 OPENXML 실측): DataBlock2 **14필드**
  //   BizUnit, SpecSeq, ModelSeq, SerialNoFrom, SerialNoTo, SrartDate, EndDate,
  //   InOutCheckYN, UserName, POYn, IsStop, POStatus, POchk, RealPOName
  //   ⚠ `SrartDate` 는 **원본 오타가 그대로 계약**이다(StartDate 아님). 고치면 기간 조건이 무시된다.
  //   ⚠ 호기 범위는 SP 가 `REPLACE(SerialNo,'#','')` 기준으로 비교한다.
  //
  // 원본 기본값(_TCAPgmControls 실측): 출하완료제외·구매대상·구매중단제외 **전부 ON('1')** ·
  //   구매계획일자 `YMD`=**오늘~오늘** · 구매진행상황 `2000279001`(선택안함) · 누적조회 `''`→`'0'` 전송
  //
  // READ-ONLY 확정: R8-a 2단 별칭역추적 + 중첩 재귀(EVDM_SPDBOMHubPOTracking → _SCOMProgressTracking)
  //   운영 기준 실테이블 DML **0건**(2026-07-31 재확인). 가드 통과 후 등재.
  // 근거: docs/bomhub-basic-web/probes/screen_2003638.md
  evdm_SPDPBOMEmpBuyStatusQuery: { serviceSeq: 2002876, block: 'DataBlock2', pgmSeq: 2003638 },

  // ── BOMHub 관리_EVDM (2003430, 일반 1차 사이클) 조회 5종 중 신규 등재 2건 ─────────────
  // 마스터(Evdm_SPDSpecMQuery_WEB)·SS1수주정보(EVDM_SPDSpecOrderInfoQuery_WEB)·SS1사양구조
  // (EVDM_SPDSpecStructureQuery, 위 :351 기존 등재)는 재사용 — 화이트리스트 무변경(T1 manifest 판정 ①②).
  // 아래 2건만 신규: SS2(쓰기 확정 SP의 웹 사본, T2 배포 완료)와 EBOM(기존 등재 키가 @PgmSeq=2003393
  // 분기에 걸려 재사용 위험 — 신규 사본 분리, T1 manifest Concern#1 (b)로 확정).
  // 근거: docs/bomhub-mgmt-web/probes/query-contract.md(T1 manifest) · docs/bomhub-mgmt-web/ddl/*.sql(T2)
  //
  // ★ EVDM_SPDSpecOrderInfoItemQuery_WEB — 원본(DEV_ONLY_SP_WHITELIST:445, 4화면 공유 DELETE+INSERT)의
  //   웹 전용 사본. placeholder 재생성 블록(원본 78~174행) 물리 삭제 — DML-0 확정(T2 R8-a 2단 감사).
  //   본문 `CASE WHEN @PgmSeq IN (2003437, 2003447)` 분기 보유 — 이 사본은 **2003430 고정 전용**,
  //   2003437(CP)/2003447 화면에 재사용 금지(그 화면 전용 EBOMCheck 로직이 실행되지 않는다).
  //   운영 배포: object_id=1947731836(2026-08-03 17:35:45 UTC). 동등성 게이트 3건 전건 PASS.
  EVDM_SPDSpecOrderInfoItemQuery_WEB: { serviceSeq: 2002732, block: 'DataBlock4', pgmSeq: 2003430 },
  // ★ evdm_SPDSummarizedEBOMQuery_WEB — 기존 evdm_SPDSummarizedEBOMQuery(위 :34, pgmSeq=2003393 고정)와
  //   달리 이 화면(2003430) 전용 pgmSeq로 고정한 신규 사본. 본문 `CASE WHEN @PgmSeq = 2003393 THEN
  //   MI.MaxItemNo ...`(MAXITEMNO 산정) 분기가 있어 기존 키를 재사용하면 2003393 전용 로직이 실행된다 —
  //   그 위험을 피하기 위해 신규 등재(어느 분기(2003393/2003676)에도 걸리지 않는 2003430로 고정).
  //   본문은 CREATE 개명 1곳만 변경(그 외 원본 원문 그대로, 정적 DML-0 확정 — T2 R8-a 2단 재감사).
  //   운영 배포: object_id=1963731893(2026-08-03 17:35:45 UTC). 동등성 게이트 PASS.
  evdm_SPDSummarizedEBOMQuery_WEB: { serviceSeq: 2002876, block: 'DataBlock2', pgmSeq: 2003430 },

  // ⛔ CP 붐 제관 웹 P2(cp-boom-fab) 쓰기 5체인(items/setM/setD/serials/serialsDelete, 전부 _WEB 사본)의
  //   SP_WHITELIST 는 frontend/lib/cpBoomFabWrite.mjs CP_BOOM_FAB_WRITE_SP_WHITELIST 로 별도 관리한다 —
  //   그 9종도 아래 조회 SP 와 같은 이유로 운영(.206)에 아직 없어(배포 리포트 전량 target:"work") 등재
  //   보류 상태다. 재시도 절차: 9종 _WEB 사본을 .206 에 배포 → 여기·저기에 등재 라인 추가 → 가드 재실행
  //   exit 0 확인. 조회 SP(EVDM_SPDProcItemAutoCreateQuery_WEB)는 아래 DEV_ONLY_SP_WHITELIST 등재 참조.
};

// ─────────────────────────────────────────────────────────────────────────────
// 개발 전용 화이트리스트 — **개발 DB(.71)에 붙어 있을 때만** 열린다
// ─────────────────────────────────────────────────────────────────────────────
//
// 왜 필요한가:
//   BOMHub 잔여 화면 상당수는 **조회 경로 자체가 실테이블에 쓴다**
//   (`…ItemQuery` 류가 캐시 테이블을 DELETE+INSERT, `…SubQry` 가 PLM IF 테이블 UPDATE).
//   그런 SP 를 `SP_WHITELIST` 에 넣으면 **운영(:3000)에서도 즉시 호출 가능**해진다.
//   웹 DB 계정이 sysadmin 이 된 뒤로 DB 가 막아 주지 않으므로, 등재 = 운영 쓰기 개방이다.
//
//   그래서 "개발서버에서 구현 테스트" 지시를 실행 가능하게 하려면
//   **접속 대상 DB 를 보고 분기**해야 한다. :3000 과 :3013 은 같은 소스를 공유하므로
//   파일을 나누는 것으로는 해결되지 않는다.
//
// ★ 설계 원칙 — **기본 거부(fail-safe)**
//   `DB_HOST` 가 개발 대역으로 **확인될 때만** 열고, 미설정·미상·운영이면 **닫는다**.
//   판정 불가를 "허용" 으로 기울이면 그 순간 운영이 열린다.
const DEV_DB_HOSTS = Object.freeze(['172.18.100.71']);

/** 지금 붙어 있는 DB 가 개발(.71)인가. 판정 불가는 false(=운영 취급).
 *
 * ⚠ **순서 의존성** — `DB_HOST` 는 `lib/db.mjs` 가 `.env.local` 을 파싱해 주입한다.
 *   따라서 `getPool()` 보다 **먼저** 이 함수를 부르면 `DB_HOST` 가 비어 **운영으로 판정**된다.
 *   API 라우트·스모크는 전부 `getPool()` 을 먼저 부르므로 실사용 경로에서는 문제가 없다.
 *   이 방향의 오판은 **거부 쪽(안전)** 이므로 그대로 둔다 — 반대로 기울이면 운영이 열린다.
 *   (ksXml 이 db.mjs 를 import 하면 순환 의존이 되므로 결합하지 않는다.)
 */
export function isDevDb() {
  const raw = String(process.env.DB_HOST || process.env.DB_SERVER || '').trim();
  if (!raw) return false;                       // 미설정 → 운영 취급
  const host = raw.split(',')[0].split(':')[0].trim();
  return DEV_DB_HOSTS.includes(host);
}

/**
 * 개발 DB 에서만 허용되는 SP. **실테이블 쓰기를 동반하는 조회 경로**가 여기 들어온다.
 * 운영(:3000)에서 호출하면 `assertWhitelisted` 가 거부한다.
 *
 * ⚠ 여기 등재해도 **운영에서 안전해지는 것이 아니다** — 운영에서 못 부르게 될 뿐이다.
 *   운영 전환은 별도 결재 사항이며, 그때는 `SP_WHITELIST` 로 옮기는 명시적 변경이 필요하다.
 */
export const DEV_ONLY_SP_WHITELIST = {
  // ── 화면11 사양옵션품번 등록 (2003489) SS2Query ──────────────────────────────
  // 🔴 **`Evdm_TPDSpecOptionItem` 를 DELETE + INSERT 한다.** 이름이 `…Query` 지만 조회가 아니다.
  //   SP 주석: "조회 데이터가 없다면 신규로 일괄 입력을 해 준다" — 상세 그리드가 캐시 재적재 방식이다.
  //   입력: DataBlock3 {BizUnit, SpecSeq, ModelSeq, SerialNo, OrderInfoSeq}
  EVDM_SPDSpecOrderInfoOptionItemQuery: { serviceSeq: 2002728, block: 'DataBlock3', pgmSeq: 2003489 },

  // ── 화면9 옵션관리 (2003490) SS2Query ────────────────────────────────────────
  // 🔴 **`Evdm_TPDSpecOrderInfoItem` 를 DELETE + INSERT 한다.**
  //   ⚠ **4화면이 공유한다**(2003496·2003519·2003690·2003490) — 하나를 열면 넷이 함께 열린다.
  //     그래서 SP_WHITELIST 가 아니라 여기에 둔다.
  //   입력: DataBlock4 {BizUnit, SpecSeq, ModelSeq, SerialNo, OrderInfoSeq, ProdPlanSeq, ProdPlanNo}
  EVDM_SPDSpecOrderInfoItemQuery: { serviceSeq: 2002732, block: 'DataBlock4', pgmSeq: 2003490 },

  // ⚠ 공통 주의 — 이 SP 들은 개발 DB 에서도 **실테이블을 갈아엎는다.** 개발 데이터가 실제로 바뀐다.
  //   또한 웹과 ERP 클라이언트가 **같은 캐시 테이블**을 재적재하므로 동시 사용 충돌 가능성이 있다
  //   (미평가 위험 — probes/screen_2003488_2003489_2003490.md §4).

  // ── CP 붐 제관 웹 P2(cp-boom-fab) 호기 자동생성 조회 — T6 `.71` 리허설 전용 (2026-09-04, T4 리뷰 Q1) ──
  // ⚠ 여기 있는 이유가 위 두 항목과 다르다. 이 SP 는 **실테이블 쓰기가 없다**.
  //   ① DML-0 근거: docs/cp-boom-fab-template-2026/ddl/manifest.json 해당 항목
  //      `"dml_targets": []` · `"exec_calls": ["sp_xml_preparedocument"]`(DDL 원문: sp_xml_preparedocument
  //      → CREATE TABLE #Temp_ProcItemAuto → INSERT INTO #Temp → SELECT — 실테이블 DML 0건).
  //      운영(.206)에 **아직 배포되지 않아서** 여기 둔다 — 9종 _WEB 사본 전량이 `.71`(ERP-DEV/EVDMDEV)
  //      에만 배포됐다(web_sp/runs/report_webdeploy_*.json 실측 glob 8건 전부 target:"work", prod 0건).
  //   ② 가드는 DEV_ONLY 항목의 운영 존재를 검사하지 않는다(spWhitelist.guard.mjs :178-181, :237의
  //      failed/notFound/exit코드는 SP_WHITELIST(=results)에서만 파생 — devResults 는 출력만 됨).
  //      **이 줄은 가드로 검증된 것이 아니다** — 근거는 위 ① manifest DDL 원문 감사다. 가드 DEV_ONLY
  //      출력의 "(쓰기 미검출 — SP_WHITELIST 로 옮길 후보)" 문구는 "안전 확인"이 아니라 "운영에 본문이
  //      없어 감사 자체가 안 된 상태"다 — 오독 금지.
  //   ③ 승격 절차: 9종 _WEB 을 .206 배포 → **이 줄을 지우고** SP_WHITELIST 에 추가(같은 커밋) →
  //      가드 재실행 exit 0. 양쪽 목록 동시 등재는 가드가 bothLists 로 exit 1 시킨다(:230-234) — 안전망.
  // 블록명 주의 — 조회는 DataBlock2(OPENXML(@docHandle, N'/ROOT/DataBlock2') — Seq/SerialNoF/SerialNoT),
  //   쓰기 4체인이 쓰는 DataBlock1 과 다르다(frontend/lib/cpBoomFabWrite.mjs 브리프 §Files 일치).
  EVDM_SPDProcItemAutoCreateQuery_WEB: { serviceSeq: 2003162, block: 'DataBlock2', pgmSeq: 2003656 },
};

/**
 * SP 호출 허가. 운영·개발 공통 SP 는 `SP_WHITELIST`, 실테이블 쓰기를 동반하는 것은
 * `DEV_ONLY_SP_WHITELIST` 에 두고 **개발 DB 접속일 때만** 통과시킨다.
 */
export function assertWhitelisted(spName) {
  if (Object.prototype.hasOwnProperty.call(SP_WHITELIST, spName)) {
    return SP_WHITELIST[spName];
  }
  if (Object.prototype.hasOwnProperty.call(DEV_ONLY_SP_WHITELIST, spName)) {
    if (isDevDb()) return DEV_ONLY_SP_WHITELIST[spName];
    throw new Error(
      `SP is dev-only and current DB is not the dev server (read-only guard): ${spName} `
      + `[DB_HOST=${process.env.DB_HOST || '(unset)'}]`,
    );
  }
  throw new Error(`SP not in whitelist (read-only guard): ${spName}`);
}

export function escapeXml(v) {
  if (v === null || v === undefined) return '';
  return String(v)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

/** { BizUnit: 2, SerialNo: 'x' } → '<ROOT><DataBlock2><BizUnit>2</BizUnit>…</DataBlock2></ROOT>' */
export function buildEnvelope(blockName, fields) {
  const inner = Object.entries(fields)
    .map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`)
    .join('');
  return `<ROOT><${blockName}>${inner}</${blockName}></ROOT>`;
}

/** 화이트리스트 SP를 표준 봉투로 EXEC — recordset 배열 반환 */
// 요청 타임아웃 60s는 db.mjs 풀 config(requestTimeout)에서 보장
// opts.companySeq/opts.userSeq: 세션 컨텍스트 (additive — 미지정 시 기존 하드코딩 1/0과 동일)
// SCM: EVDM_SPUDealStatementQuery가 IF @CompanySeq=5 분기 보유 — 세션값 전달 필수(pilot_contracts.md §2)
export async function execQuerySp(pool, spName, fields, opts = {}) {
  const meta = assertWhitelisted(spName);
  const xml = buildEnvelope(meta.block, fields);
  const req = pool.request();
  req.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
  req.input('xmlFlags', sql.Int, 2);
  req.input('ServiceSeq', sql.Int, meta.serviceSeq);
  req.input('WorkingTag', sql.NVarChar(10), 'Q');
  req.input('CompanySeq', sql.Int, opts.companySeq ?? 1);
  req.input('LanguageSeq', sql.Int, 1);
  req.input('UserSeq', sql.Int, opts.userSeq ?? 0);
  req.input('PgmSeq', sql.Int, meta.pgmSeq ?? PGM_SEQ);

  // ─── opts.timeoutMs: 요청별 실행 상한 (2026-07-28 R04 — ARCH-01 A-1 / ARCH-02 §3) ─────────
  // 미지정이면 기존과 완전히 동일하게 동작한다(풀 config 의 requestTimeout=60s 만 적용).
  //
  // 왜 필요한가: 조회조건 검증은 **입력이 얼마나 넓은가**를 보는데, 실제 비용은 데이터 분포에 좌우된다.
  //   호기 1개짜리 요청도 20,000행/5.6초가 나오고, `TOP N` 은 성능 방어가 못 된다는 것이
  //   실측으로 반증됐다(DEPLOY.md §4.3 — 원본 6,264ms vs 사본 6,179ms, 1.4% 차이).
  //   따라서 **분포에 의존하지 않는 방어선**이 하나는 있어야 한다. 그것이 이 타임아웃이다.
  //
  // ★ 초과 시 `req.cancel()` 로 **서버측 실행까지 중단**시킨다.
  //   Promise 만 버리고 응답을 끊으면 DB 는 계속 돌아 커넥션과 CPU를 물고 있는다 — 그건 방어가 아니다.
  if (!opts.timeoutMs) {
    const result = await req.execute(spName);
    return result.recordset ?? [];
  }

  let timer;
  try {
    const result = await Promise.race([
      req.execute(spName),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          try { req.cancel(); } catch { /* 이미 끝난 요청이면 무시 */ }
          const e = new Error(`SP 실행이 ${opts.timeoutMs}ms 를 초과해 중단했습니다: ${spName}`);
          e.code = 'SP_TIMEOUT';
          reject(e);
        }, opts.timeoutMs);
      }),
    ]);
    return result.recordset ?? [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 화이트리스트 SP를 서수(ordinal) 행 모드로 EXEC — 동명 중복 컬럼 SP용.
 * @returns {{columns: string[], rows: any[][]}}
 */
export async function execQuerySpArray(pool, spName, fields) {
  const meta = assertWhitelisted(spName);
  const xml = buildEnvelope(meta.block, fields);
  const req = pool.request();
  req.arrayRowMode = true;
  req.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
  req.input('xmlFlags', sql.Int, 2);
  req.input('ServiceSeq', sql.Int, meta.serviceSeq);
  req.input('WorkingTag', sql.NVarChar(10), 'Q');
  req.input('CompanySeq', sql.Int, 1);
  req.input('LanguageSeq', sql.Int, 1);
  req.input('UserSeq', sql.Int, 0);
  req.input('PgmSeq', sql.Int, meta.pgmSeq ?? PGM_SEQ);
  const result = await req.execute(spName);
  const recordset = result.recordsets?.[0] ?? [];
  const columns = (recordset.columns ?? []).map((c) => c.name);
  return { columns, rows: recordset };
}

/**
 * 화이트리스트 SP를 EXEC하고 전체 recordsets(배열의 배열)를 그대로 반환 — 다중 SELECT(피벗 헤더/행/값 등)를
 * 반환하는 SP용. execQuerySp는 result.recordset(=recordsets[0])만 반환해 2번째 이후 SELECT를 버리므로 부적합할 때 사용.
 * (bomhub-query Phase4: EVDM_SPDSpecOrderInfoResult_AT가 #DynamicColunmSet/#DynamicFixDataSet/#DynamicDataSet
 *  3개 SELECT를 순서대로 반환하는 것을 실측 — lib/bomHubOrderResult.mjs 참조)
 * @returns {Promise<any[][]>}
 */
export async function execQuerySpAllRecordsets(pool, spName, fields, opts = {}) {
  const meta = assertWhitelisted(spName);
  const xml = buildEnvelope(meta.block, fields);
  const req = pool.request();
  req.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
  req.input('xmlFlags', sql.Int, 2);
  req.input('ServiceSeq', sql.Int, meta.serviceSeq);
  req.input('WorkingTag', sql.NVarChar(10), 'Q');
  req.input('CompanySeq', sql.Int, opts.companySeq ?? 1);
  req.input('LanguageSeq', sql.Int, 1);
  req.input('UserSeq', sql.Int, opts.userSeq ?? 0);
  req.input('PgmSeq', sql.Int, meta.pgmSeq ?? PGM_SEQ);

  // opts.timeoutMs — execQuerySp 와 동일 규약. 2026-07-28 추가.
  // 이전에는 이 함수만 타임아웃을 무시했다. 호출부가 timeoutMs 를 넘겨도 조용히 버려져,
  // "상한을 걸어두었다"고 믿는 코드가 실제로는 풀 전역 60초에만 의존하고 있었다.
  // 다중 결과셋 SP 는 오히려 무거운 쪽이므로 여기에 상한이 더 필요하다.
  if (!opts.timeoutMs) {
    const result = await req.execute(spName);
    return result.recordsets ?? [];
  }
  let timer;
  try {
    const result = await Promise.race([
      req.execute(spName),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          try { req.cancel(); } catch { /* 이미 끝난 요청이면 무시 */ }
          const e = new Error(`SP 실행이 ${opts.timeoutMs}ms 를 초과해 중단했습니다: ${spName}`);
          e.code = 'SP_TIMEOUT';
          reject(e);
        }, opts.timeoutMs);
      }),
    ]);
    return result.recordsets ?? [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 다중 행 봉투 — 선택 호기(제품) 여러 건을 같은 block 이름으로 반복해 한 ROOT에 담는다.
 * (buyreq 화면 evdm_SPDPBOMChkQuery: #TMP_Seq에 전 행 적재 + 필터 스칼라는 마지막 행값으로 브로드캐스트 — probe §1.3)
 * { blockName: 'DataBlock2', rows: [{BizUnit:2,...}, {BizUnit:2,...}] }
 *   → '<ROOT><DataBlock2>…</DataBlock2><DataBlock2>…</DataBlock2></ROOT>'
 */
export function buildMultiRowEnvelope(blockName, rows) {
  const inner = rows
    .map((fields) => {
      const fieldsXml = Object.entries(fields)
        .map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`)
        .join('');
      return `<${blockName}>${fieldsXml}</${blockName}>`;
    })
    .join('');
  return `<ROOT>${inner}</ROOT>`;
}

/**
 * 화이트리스트 SP를 다중 행 봉투(buildMultiRowEnvelope)로 EXEC — execQuerySp와 동일 바인딩, xml만 다중행.
 * extraScalars: 표준 8개 파라미터 외 추가 스칼라 파라미터 { [name]: { type, value } } (mssql 타입).
 */
export async function execQuerySpRows(pool, spName, rows, extraScalars = {}) {
  const meta = assertWhitelisted(spName);
  const xml = buildMultiRowEnvelope(meta.block, rows);
  const req = pool.request();
  req.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
  req.input('xmlFlags', sql.Int, 2);
  req.input('ServiceSeq', sql.Int, meta.serviceSeq);
  req.input('WorkingTag', sql.NVarChar(10), 'Q');
  req.input('CompanySeq', sql.Int, 1);
  req.input('LanguageSeq', sql.Int, 1);
  req.input('UserSeq', sql.Int, 0);
  req.input('PgmSeq', sql.Int, meta.pgmSeq ?? PGM_SEQ);
  for (const [name, spec] of Object.entries(extraScalars)) {
    req.input(name, spec.type, spec.value);
  }
  const result = await req.execute(spName);
  return result.recordset ?? [];
}
