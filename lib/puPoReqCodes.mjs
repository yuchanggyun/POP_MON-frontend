// frontend/lib/puPoReqCodes.mjs
// 구매요청입력(FrmPUORDPOReq, PgmSeq=1125) 코드 상수 + 순수함수.
// BOMHub(2003497) 점프 수신측 + 단건 조회(POReqSeq) 화면.
// 클라이언트/서버 공용 — DB 접근·네트워크 절대 금지 (Task 6/8 웹 구현의 기반 모듈).
// 근거: docs/erp-buyreq-web/probes/screen_1125_poreq.md (2026-07-13 실측, 소스 전용 조사).
// 구조는 자매 화면(BOMHub 2003497)의 frontend/lib/bomHubBuyReqCodes.mjs(불변성·순수함수)를 그대로 따른다.
//
// Controller 결정 (task-4-brief.md보다 우선):
// 1) probe §3 실측 — 1125엔 목록검색 SP가 없다("확인불가", 부록#3). 단독 조회 모드는
//    POReqSeq 단건 로딩이므로 plan 원안의 LIST_COLS 대신 DOC_HEADER_COLS(헤더)+DOC_ITEM_COLS
//    (라인)를 export한다.
// 2) DEFAULTS는 단건조회 초기값(빈 poReqSeq)+점프모드 기본값만 최소로 둔다(YAGNI).
// 3) 컬럼 개수는 assert하지 않는다(bomHubBuyReqCodes의 105 vs 104 실측 불일치 교훈 — buyreq 교훈).

/**
 * SS 그리드(DataBlock2) 72열 — probe §4.2 실측 표(`_TCAPgmSheets` PgmSeq=1125 ControlSeq=30).
 * 점프출력(§1: evdm_SPDPBOMJumpQuery + _SCOMSourceDailyJumpQuery)이 필드명 일치로 이 시트에
 * 얹히고, m23 JumpInAdd Lua가 전행을 WorkingTag='A'로 표식한다(§4.1).
 *
 * align: probe §4.2 CellType 범례(0=텍스트,1=숫자,2=코드도움,4=체크박스,6=날짜) 기준
 * CellType=1(숫자)만 'right' (bomHubBuyReqCodes.mjs와 동일 원칙).
 *
 * editable: probe §4.2 "편집(웹 JumpGrid)" 컬럼을 그대로 채택한다. 단 probe 본문이 명시하듯
 * 이 판정은 "권고"다(부록#1) — 시트 ReadClass/WriteClass가 72열 전부 0(정적 잠금 미설정)이라
 * 실제 런타임 잠금은 Lua에도 없어 "확인불가"이며, §4.2의 편집열은 CellType+Save소비필드+구매요청
 * 실무관행에 근거한 권고다. 라이브 화면 육안검증으로 확정 필요(후속 태스크).
 *
 * 라벨 출처: Title이 실제 한글 캡션인 컬럼(1~40, 57, 61~64, 69~70)은 그대로 채택. §4.2 그룹행
 * (41~50 "원천테이블번호~원천이전테이블번호", 65~68 "자재소요코드/번호·생산계획코드/번호")은
 * 시작/끝 컬럼만 명시 캡션이 있고 중간 필드는 개별 캡션이 probe에 없어 key를 label로 둔다
 * (bomHubBuyReqCodes.mjs의 OrderInfoSeq류 처리와 동일 원칙 — 캡션을 지어내지 않음).
 * Memo1~6(51~56)·UMinorName1~3(58~60)도 개별 한글 캡션이 probe에 없어 key를 label로 둔다.
 *
 * Memo1~6 editable 판정: probe 원문이 "readonly/editable"로 모호하게 표기(§4.2 51~56행).
 * 소비테이블(§2.4 `_TPUORDPOReqItem.Memo1~6`)이 nullable 자유기재 필드이지만, probe 표기가
 * 불명확하여 라이브 검증 전까지 보수 기본값(editable:false)을 적용한다. Task 12 쓰기후보
 * 항목으로 남겨뒀으므로 후속 검증 시 true로 변경 가능.
 *
 * NAME/표시 필드 editable 소실 함정 (Task 13 리뷰게이트 수정): probe §4.2가 편집 권고한 컬럼 중
 * PJTName/PJTNo/WBSName/SMInOutTypeName/CurrName/IsOption/WHName/MakerName/
 * UMinorName1~3/CustName/CCtrName(13개)는 write 화이트리스트(WRITE_ITEM_KEYS, §2.4)에 없다.
 * 데스크톱은 이 컬럼이 코드도움 위젯이라 편집 시 페어 Seq(PJTSeq/WBSSeq/SMInOutType/CurrSeq/
 * WHSeq/MakerSeq/UMinorSeq1~3/CustSeq/CCtrSeq)가 함께 갱신되지만, 웹은 plain input이라
 * 코드도움 미구현 상태 — 편집해도 저장 시 조용히 소실된다. 코드도움을 구현하기 전까지
 * editable:false로 고정한다(페어 Seq가 persistence 담당).
 */
export const JUMP_GRID_COLS = [
  { key: 'POReqSerl', label: '구매요청순번', align: 'right', editable: false },
  { key: 'POReqSeq', label: '구매요청코드', align: 'right', editable: false },
  { key: 'PJTName', label: '프로젝트', editable: false }, // NAME/표시 필드: write 화이트리스트 밖(§2.4) — 편집 소실 함정 방지로 비편집(코드도움 미구현). 페어 Seq(PJTSeq)가 persistence.
  { key: 'PJTNo', label: '프로젝트번호', editable: false }, // NAME/표시 필드: write 화이트리스트 밖(§2.4) — 편집 소실 함정 방지로 비편집(코드도움 미구현). 페어 Seq(PJTSeq)가 persistence.
  { key: 'WBSName', label: 'WBS', editable: false }, // NAME/표시 필드: write 화이트리스트 밖(§2.4) — 편집 소실 함정 방지로 비편집(코드도움 미구현). 페어 Seq(WBSSeq)가 persistence.
  { key: 'ItemName', label: '품명', editable: false },
  { key: 'ItemNo', label: '품번', editable: false },
  { key: 'Spec', label: '규격', editable: false },
  { key: 'ItemSeq', label: '품목내부코드', align: 'right', editable: false },
  { key: 'UnitName', label: '구매단위', editable: false },
  { key: 'UnitSeq', label: '구매단위코드', editable: false },
  { key: 'Qty', label: '요청수량', align: 'right', editable: true },
  { key: 'DelvDate', label: '납기요청일', editable: true },
  { key: 'LeadTime', label: '조달일수', align: 'right', editable: false },
  { key: 'SMInOutTypeName', label: '내/외자구분', editable: false }, // NAME/표시 필드: write 화이트리스트 밖(§2.4) — 편집 소실 함정 방지로 비편집. 페어 SMInOutType(코드도움 드롭다운)이 persistence.
  // [Task 22] 코드도움 드롭다운으로 편집 가능(§13). WRITE_ITEM_KEYS에 있으므로 편집 소실 함정 없음
  // (editable ⊆ WRITE_ITEM_KEYS 불변식 통과). 점프 SP가 미방출 + NOT NULL·센티널 없음 → UI 공급이 유일 경로.
  { key: 'SMInOutType', label: '내/외자코드', align: 'right', editable: true },
  { key: 'Remark', label: '비고', editable: true },
  { key: 'Price', label: '단가', align: 'right', editable: true },
  { key: 'IsVAT', label: '부가세포함', editable: true },
  { key: 'VATRate', label: '부가세율', align: 'right', editable: false },
  { key: 'CurAmt', label: '금액', align: 'right', editable: false },
  { key: 'CurVAT', label: '부가세', align: 'right', editable: false },
  { key: 'TotCurAmt', label: '금액계', align: 'right', editable: false },
  { key: 'CurrName', label: '통화', editable: false }, // NAME/표시 필드: write 화이트리스트 밖(§2.4) — 편집 소실 함정 방지로 비편집(코드도움 미구현). 페어 Seq(CurrSeq)가 persistence.
  { key: 'CurrSeq', label: '통화내부코드', editable: false },
  { key: 'ExRate', label: '환율', align: 'right', editable: true },
  { key: 'DomPrice', label: '원화단가', align: 'right', editable: false },
  { key: 'DomAmt', label: '원화금액', align: 'right', editable: false },
  { key: 'DomVAT', label: '원화부가세', align: 'right', editable: false },
  { key: 'TotDomAmt', label: '원화금액계', align: 'right', editable: false },
  { key: 'IsOption', label: '옵션유무', editable: false }, // NAME/표시 필드: write 화이트리스트 밖(§2.4) — 편집 소실 함정 방지로 비편집(코드도움 미구현). 페어 Seq가 persistence.
  { key: 'STDUnitName', label: '기준단위', editable: false },
  { key: 'STDUnitSeq', label: '기준단위코드', align: 'right', editable: false },
  { key: 'STDUnitQty', label: '기준단위수량', align: 'right', editable: false },
  { key: 'WHName', label: '창고', editable: false }, // NAME/표시 필드: write 화이트리스트 밖(§2.4) — 편집 소실 함정 방지로 비편집(코드도움 미구현). 페어 Seq(WHSeq)가 persistence.
  { key: 'WHSeq', label: '창고내부코드', align: 'right', editable: false },
  { key: 'MakerName', label: 'Maker', editable: false }, // NAME/표시 필드: write 화이트리스트 밖(§2.4) — 편집 소실 함정 방지로 비편집(코드도움 미구현). 페어 Seq(MakerSeq)가 persistence.
  { key: 'MakerSeq', label: 'Maker코드', editable: false },
  { key: 'PJTSeq', label: '프로젝트내부코드', align: 'right', editable: false },
  { key: 'WBSSeq', label: 'WBS내부코드', align: 'right', editable: false },
  { key: 'FromTableSeq', label: '원천테이블번호', align: 'right', editable: false },
  { key: 'FromSeq', label: 'FromSeq', align: 'right', editable: false },
  { key: 'FromSerl', label: 'FromSerl', align: 'right', editable: false },
  { key: 'FromSubSerl', label: 'FromSubSerl', align: 'right', editable: false },
  { key: 'ToTableSeq', label: 'ToTableSeq', align: 'right', editable: false },
  { key: 'FromQty', label: 'FromQty', align: 'right', editable: false },
  { key: 'FromSTDQty', label: 'FromSTDQty', align: 'right', editable: false },
  { key: 'FromAmt', label: 'FromAmt', align: 'right', editable: false },
  { key: 'FromVAT', label: 'FromVAT', align: 'right', editable: false },
  { key: 'PrevFromTableSeq', label: '원천이전테이블번호', align: 'right', editable: false },
  { key: 'Memo1', label: 'Memo1', editable: false }, // Memo1~6: probe §4.2 셀이 "readonly/editable" 미해결 — 라이브 검증 전 보수 기본값 false (Task 12 쓰기후보 제외)
  { key: 'Memo2', label: 'Memo2', editable: false },
  { key: 'Memo3', label: 'Memo3', editable: false },
  { key: 'Memo4', label: 'Memo4', editable: false },
  { key: 'Memo5', label: 'Memo5', editable: false },
  { key: 'Memo6', label: 'Memo6', editable: false },
  { key: 'StockQty', label: '현재고', align: 'right', editable: false },
  { key: 'UMinorName1', label: 'UMinorName1', editable: false }, // NAME/표시 필드: write 화이트리스트 밖(§2.4) — 편집 소실 함정 방지로 비편집(코드도움 미구현). 페어 Seq(UMinorSeq1)가 persistence.
  { key: 'UMinorName2', label: 'UMinorName2', editable: false }, // NAME/표시 필드: write 화이트리스트 밖(§2.4) — 편집 소실 함정 방지로 비편집(코드도움 미구현). 페어 Seq(UMinorSeq2)가 persistence.
  { key: 'UMinorName3', label: 'UMinorName3', editable: false }, // NAME/표시 필드: write 화이트리스트 밖(§2.4) — 편집 소실 함정 방지로 비편집(코드도움 미구현). 페어 Seq(UMinorSeq3)가 persistence.
  { key: 'CustName', label: '거래처', editable: false }, // NAME/표시 필드: write 화이트리스트 밖(§2.4) — 편집 소실 함정 방지로 비편집(코드도움 미구현). 페어 Seq(CustSeq)가 persistence.
  { key: 'CustSeq', label: '거래처내부코드', align: 'right', editable: false },
  { key: 'DVDate', label: '수주납기일', editable: false },
  { key: 'PODueDate', label: '발주예정일', editable: true },
  { key: 'MRPDailySeq', label: '자재소요코드', align: 'right', editable: false },
  { key: 'MRPDailyNo', label: '자재소요번호', editable: false },
  { key: 'ProdPlanSeq', label: '생산계획코드', align: 'right', editable: false },
  { key: 'ProdPlanNo', label: '생산계획번호', editable: false },
  { key: 'CCtrName', label: '활동센터', editable: false }, // NAME/표시 필드: write 화이트리스트 밖(§2.4) — 편집 소실 함정 방지로 비편집(코드도움 미구현). 페어 Seq(CCtrSeq)가 persistence.
  { key: 'CCtrSeq', label: '활동센터코드', align: 'right', editable: false },
  { key: 'SourceType', label: 'SourceType', editable: false },
  { key: 'SourceSeq', label: 'SourceSeq', align: 'right', editable: false },
  // 진행연결(_TCOMSourceDaily) From 키 — .226 실측(Task 16 STEP 0): evdm_SPDPBOMJumpQuery 출력 51열에
  // SourceType/SourceSeq/SourceSerl는 부재, BomOrderSeq/BomOrderSerl(원천 BOM 오더 키)만 존재. 이 두 열이
  // pickJumpColumns 화이트리스트를 통과해야 클라→write API→execPoReqCreateChain까지 전달되어 링크행의
  // FromSeq/FromSerl로 쓰인다. 표시 목적 아님(내부 seq) — readonly 고정.
  { key: 'BomOrderSeq', label: 'BOM오더코드', align: 'right', editable: false },
  { key: 'BomOrderSerl', label: 'BOM오더순번', align: 'right', editable: false },
];

/**
 * 단건 조회 헤더 표시 컬럼 — probe §3 `_SPUORDPOReqQuery`(2357/1) 출력 12열 그대로.
 * 라벨은 probe에 캡션이 없어 §2.3 소비필드 설명(요청부서/담당자 등) 및 §4.2에서 이미 쓰인
 * 동일 필드(SMInOutType류)의 한글 표기를 재사용해 부여한다(지어낸 캡션 아님).
 */
export const DOC_HEADER_COLS = [
  { key: 'POReqSeq', label: '구매요청코드' },
  { key: 'POReqNo', label: '구매요청번호' },
  { key: 'UMPOReqType', label: '구매요청구분' },
  { key: 'ReqDate', label: '요청일자' },
  { key: 'DeptSeq', label: '요청부서코드' },
  { key: 'EmpSeq', label: '요청담당자코드' },
  { key: 'Remark', label: '비고' },
  { key: 'IsPJT', label: '프로젝트여부' },
  { key: 'EmpName', label: '요청담당자' },
  { key: 'DeptName', label: '요청부서' },
  { key: 'SMInOutType', label: '내/외자코드' },
  { key: 'IsStop', label: '중단여부' },
];

/**
 * 단건 조회 라인 그리드 컬럼 — probe §3 `_SPUORDPOReqItemQuery`(2357/2) 출력 "~50열" 근사.
 * probe가 개별 컬럼을 전부 나열하지 않아("라인 원본 + enrichment + 금액재계산"으로만 요약),
 * 아래 3개 원천을 합성한다(각 필드는 probe 명시 근거 有 — 지어낸 필드 없음):
 *  1) §2.4 `_SPUORDPOReqItemSave` 소비필드(=`_TPUORDPOReqItem` 라인 원본) 중 순수 감사필드
 *     (CompanySeq/LastUserSeq/LastDateTime)만 제외 — 화면 그리드 표시 대상 아님.
 *  2) §3 명시 enrichment: ItemName/ItemNo/Spec/UnitName/STDUnitName/MakerName/PJTNo/PJTName/
 *     WBSName/CurrName.
 *  3) §3 명시 금액재계산: CurAmt/CurVAT/TotCurAmt/DomAmt/DomVAT/TotDomAmt.
 * 합계 52열로 probe의 "~50"과 근사(정확 목록 미제공이라 카운트는 assert하지 않음 — buyreq 교훈).
 * 라벨은 §4.2 JUMP_GRID_COLS에서 이미 확정한 동일 필드의 한글 캡션을 재사용한다.
 */
export const DOC_ITEM_COLS = [
  // 라인 원본 (§2.4 소비필드, 감사필드 제외)
  { key: 'POReqSeq', label: '구매요청코드' },
  { key: 'POReqSerl', label: '구매요청순번' },
  { key: 'ItemSeq', label: '품목내부코드' },
  { key: 'UnitSeq', label: '구매단위코드' },
  { key: 'Qty', label: '요청수량' },
  { key: 'MakerSeq', label: 'Maker코드' },
  { key: 'DelvDate', label: '납기요청일' },
  { key: 'SMInOutType', label: '내/외자코드' },
  { key: 'Remark', label: '비고' },
  { key: 'StdUnitSeq', label: '기준단위코드' },
  { key: 'StdUnitQty', label: '기준단위수량' },
  { key: 'PJTSeq', label: '프로젝트내부코드' },
  { key: 'WBSSeq', label: 'WBS내부코드' },
  { key: 'IsStop', label: '중단여부' },
  { key: 'StopDate', label: '중단일자' },
  { key: 'StopEmpSeq', label: '중단자코드' },
  { key: 'StopRemark', label: '중단사유' },
  { key: 'CurrSeq', label: '통화내부코드' },
  { key: 'ExRate', label: '환율' },
  { key: 'Price', label: '단가' },
  { key: 'DomPrice', label: '원화단가' },
  { key: 'IsVAT', label: '부가세포함' },
  { key: 'BOMSerl', label: 'BOM순번' },
  { key: 'WHSeq', label: '창고내부코드' },
  { key: 'Memo1', label: 'Memo1' },
  { key: 'Memo2', label: 'Memo2' },
  { key: 'Memo3', label: 'Memo3' },
  { key: 'Memo4', label: 'Memo4' },
  { key: 'Memo5', label: 'Memo5' },
  { key: 'Memo6', label: 'Memo6' },
  { key: 'UMinorSeq1', label: 'UMinorSeq1' },
  { key: 'UMinorSeq2', label: 'UMinorSeq2' },
  { key: 'UMinorSeq3', label: 'UMinorSeq3' },
  { key: 'CustSeq', label: '거래처내부코드' },
  { key: 'PODueDate', label: '발주예정일' },
  { key: 'CCtrSeq', label: '활동센터코드' },
  { key: 'SourceType', label: 'SourceType' }, // §2.4 A-branch INSERT 명시 컬럼(점프 원천 연결)
  { key: 'SourceSeq', label: 'SourceSeq' },
  { key: 'SourceSerl', label: 'SourceSerl' },
  // enrichment (§3 명시)
  { key: 'ItemName', label: '품명' },
  { key: 'ItemNo', label: '품번' },
  { key: 'Spec', label: '규격' },
  { key: 'UnitName', label: '구매단위' },
  { key: 'STDUnitName', label: '기준단위' },
  { key: 'MakerName', label: 'Maker' },
  { key: 'PJTNo', label: '프로젝트번호' },
  { key: 'PJTName', label: '프로젝트' },
  { key: 'WBSName', label: 'WBS' },
  { key: 'CurrName', label: '통화' },
  // 금액 재계산 (§3 명시)
  { key: 'CurAmt', label: '금액' },
  { key: 'CurVAT', label: '부가세' },
  { key: 'TotCurAmt', label: '금액계' },
  { key: 'DomAmt', label: '원화금액' },
  { key: 'DomVAT', label: '원화부가세' },
  { key: 'TotDomAmt', label: '원화금액계' },
];

/**
 * 초기값 — 단건조회(빈 poReqSeq) + 점프모드 기본값만 최소로 둔다(controller 결정 #2, YAGNI).
 * - poReqSeq: null — probe §3 "중대 특성"(1125 조회는 POReqSeq 단건 상세로딩) 실측에 따라
 *   목록 없이 화면 진입 시 아직 선택된 문서가 없는 상태를 표현.
 * - jumpWorkingTag: 'A' — probe §4.1 m23 JumpInAdd ex6 Lua("for row: SS.WorkingTag='A'")
 *   실측. 점프 수신 전행은 신규(A)로 고정되어 §2.4 INSERT(A-branch)로 저장된다.
 */
export const DEFAULTS = {
  poReqSeq: null,
  jumpWorkingTag: 'A',
};

// ─── 라인 조달구분(SMInOutType) 코드도움 (Task 22) ───────────────────────────
//
// 데스크톱 1125의 코드도움 체인을 **운영 `.206`에서 전수 실측**해 그대로 재현한다(probe §13).
// 체인(각 링크 `.206` 실측):
//   `_TCAPgmSheets`(EVDMCommon, PgmSeq=1125, ControlSeq=30)
//     · Col 15 SMInOutTypeName: CellType=2(코드도움), CodeHelpConst=19998, CodeHelpParams='8008|1004|1|'
//     · Col 16 SMInOutType:     CellType=1(숫자),  ControlKey='HID' → 데스크톱에선 **숨김 페어 코드열**
//   → `_TCACodeHelpData`(CodeHelpSeq=19998) = '시스템제공기타코드'
//        CodeHelpSpName=`_SCACodeHelpSMinor`, TableName=`_TDASMinor`,
//        SeqColumnName=`MinorSeq`, NameColumnName=`MinorName`, Param1=`MajorSeq`
//   → 시트 CodeHelpParams 1번째 토큰 `8008` = @Param1 = MajorSeq
//   → SP 본문 실측(동적 SQL 최종 형태):
//        `SELECT ISNULL(...,A.MinorName), A.MinorSeq FROM _TDASMinor A
//           WHERE A.CompanySeq=@CompanySeq AND A.MajorSeq=8008 ORDER BY A.MinorSort`
//        → **IsUse 필터 없음**(`.206` 8008 전 행 IsUse=NULL), 정렬은 MinorSort.
//
// ⚠ CLAUDE.md의 "SM* = `_TDASMajor`/`_TDASMinor`" 일반칙은 여기서 성립하나, **MajorSeq는 8007이 아니라
//   8008**이다(추측 금지 — 시트 파라미터 실측으로만 확정). `_TDASMajor` 실측: 8008='수입구분',
//   8007='내외자구분'. 시트 Title은 '내/외자구분'이지만 실제 코드도움 목록은 **8008(수입구분)** 이다.
//   따라서 `.206` `_TPUORDPOReqItem`에 존재하는 8007001(내자)/8007002(외자)는 1125 코드도움으로는
//   선택 불가한 값이다(타 화면/레거시 유입) — 데스크톱 충실 재현이므로 목록에 넣지 않는다.
//
// 값·표시명은 `.206` `_TDASMinor`(MajorSeq=8008) 13행 실측 그대로(지어낸 캡션 없음).
// CompanySeq 1~6 전사 MinorName 편차 0건(실측: `HAVING COUNT(DISTINCT MinorName)>1` → 0행)이라
// 회사별 분기 없이 단일 상수로 고정한다.
export const SM_INOUT_TYPE_OPTIONS = [
  { value: 8008001, label: '내수' },
  { value: 8008002, label: 'Local1(후LC)' },
  { value: 8008003, label: 'Local2(선LC)' },
  { value: 8008004, label: '직수입' },
  { value: 8008005, label: '일반수입' },
  { value: 8008006, label: '중계무역(수입)' },
  { value: 8008007, label: '수탁판매수입' },
  { value: 8008008, label: '외국인수수입' },
  { value: 8008009, label: '위탁가공무역(수입)' },
  { value: 8008010, label: '위탁가공무역(현지수입)' },
  { value: 8008011, label: '수탁가공무역(수입)' },
  { value: 8008012, label: '무환수입' },
  { value: 8008013, label: 'Local수입' },
];

/**
 * 라인 조달구분 프리필 기본값 = 8008001(내수).
 * 근거: `.206` `_TPUORDPOReqItem` 전수 분포 실측(878,962행) — 8008001 838,138(95.4%) · 8007001 36,228(4.1%)
 * · 8008004 2,846(0.3%) · 0 1,343 · 8007002 389 · 8008002 14 · 8008003 3 · 1 → 1.
 * 1125 코드도움 목록(8008) 안에서 압도적 다수. **조용한 기본값이 아니다** — 드롭다운에 값이 보이도록
 * 프리필하고(seedItemDefaults) 사용자가 저장 전 확인·변경한다(혼재 문서 지원 = 라인별 드롭다운 채택 이유).
 */
export const SM_INOUT_TYPE_DEFAULT = 8008001;

const SM_INOUT_TYPE_VALUES = new Set(SM_INOUT_TYPE_OPTIONS.map((o) => o.value));

/** 코드값이 1125 코드도움 목록(MajorSeq=8008) 안에 있는가. 문자열/숫자 관대 판정. */
export function isValidSMInOutType(v) {
  const n = Math.floor(Number(v));
  return Number.isInteger(n) && SM_INOUT_TYPE_VALUES.has(n);
}

/**
 * 점프 수신 행 → 라인 편집맵 시드(키=행 인덱스). 점프 SP(`evdm_SPDPBOMJumpQuery`)는 SMInOutType을
 * **방출하지 않고**(§1.1 출력 51열에 부재) `_TDAItem*`에도 해당 컬럼이 없어 파생 불가 →
 * 값의 유일한 공급원이 UI다. 서버 required(400)는 최종 방어선으로 유지되므로 프리필 누락 시엔
 * 저장이 400으로 막힌다(조용한 실패 없음).
 *
 * 행에 이미 유효한 코드가 실려 있으면(미래에 점프 SP가 방출하게 되더라도) 덮어쓰지 않는다 —
 * 원본 충실 우선. 유효하지 않거나 없을 때만 기본값을 시드한다.
 * 순수함수(입력 불변): 새 Map을 반환한다.
 */
export function seedItemDefaults(rows) {
  const seeded = new Map();
  if (!Array.isArray(rows)) return seeded;
  rows.forEach((r, i) => {
    if (isValidSMInOutType(collapseDup(r?.SMInOutType))) return; // 원본값 존중
    seeded.set(i, { SMInOutType: SM_INOUT_TYPE_DEFAULT });
  });
  return seeded;
}

const JUMP_GRID_KEYS = new Set(JUMP_GRID_COLS.map((c) => c.key));

/** 원 recordset 행(점프 payload 병합본) → JUMP_GRID_COLS에 정의된 키만 선별(누락 키는 null). */
export function pickJumpColumns(row) {
  const out = {};
  for (const key of JUMP_GRID_KEYS) out[key] = row[key] ?? null;
  return out;
}

// ─── 쓰기(생성) 배선 순수함수 (Task 12) ──────────────────────────────────────
//
// write API 라인 화이트리스트 37키 — pages/api/pu-poreq/write.ts ITEM_FIELDS(§2.4
// _SPUORDPOReqItemSave 소비)와 정렬돼야 하는 SERVER CONTRACT MIRROR다. 둘 중 하나만
// 바뀌면 필드가 조용히 유실되므로 함께 관리한다(서버가 최종 재검증하지만 클라도 선별해 밀반입 차단).
export const WRITE_ITEM_KEYS = [
  'ItemSeq', 'UnitSeq', 'Qty', 'MakerSeq', 'DelvDate', 'SMInOutType', 'Remark',
  // ★ [E3] `.206` 스키마 실측: svc 2222 DataBlock2의 기준단위 케이싱은 **비대칭**이다 —
  //   `STDUnitSeq`(대문자 STD) + `StdUnitQty`(소문자 Std). 절대 일괄치환 금지(§12).
  'STDUnitSeq', 'StdUnitQty', 'PJTSeq', 'WBSSeq', 'CurrSeq', 'ExRate', 'Price',
  'CurAmt', 'CurVAT', 'DomPrice', 'DomAmt', 'DomVAT', 'IsVAT', 'BOMSerl', 'WHSeq',
  'Memo1', 'Memo2', 'Memo3', 'Memo4', 'Memo5', 'Memo6',
  'UMinorSeq1', 'UMinorSeq2', 'UMinorSeq3', 'CustSeq', 'PODueDate', 'CCtrSeq',
  'SourceType', 'SourceSeq', 'SourceSerl',
  // 진행연결 From 키(Task 16 STEP 0=CASE 2 실측) — write API ITEM_FIELDS와 미러. 링크행 FromSeq/FromSerl
  // 원천. ItemSave OPENXML WITH엔 없는 필드라 DataBlock2에 실려도 무해(inert), ord8 전용 봉투에서만 사용.
  'BomOrderSeq', 'BomOrderSerl',
];

// write.ts에서 type:'flag'로 소비되는 라인 필드 — coerce가 엄격매치(v==='1'||v===1)라
// nchar 패딩('1 ')/'Y'가 오면 '0'으로 뒤집혀 조용히 꺼진다. 전송 전 정규화 대상(buyreq 교훈).
const WRITE_FLAG_KEYS = ['IsVAT'];

/** 조회 SP 중복 SELECT로 mssql이 배열로 준 셀 값을 마지막 스칼라로 접는다(buyreq collapseDup 교훈). */
const collapseDup = (v) => (Array.isArray(v) ? v[v.length - 1] : v);

/** nchar 패딩/대소문자 관대 플래그 판정(bomHubBuyReqCodes.normalizeFlag와 동일 규칙). */
export function normalizeFlag(v) {
  const s = String(v ?? '').trim();
  return s === '1' || s.toUpperCase() === 'Y';
}

/**
 * 점프 그리드 행(+인라인 편집 병합본) → write API 라인 shape(화이트리스트 37키만).
 *
 * ★ 기준단위 케이싱 — **비대칭** ([E3] Task 21 `.206` 스키마 전수감사로 확정. [D1] 절반 오류 정정):
 *   svc 2222 DataBlock2의 OPENXML 요소명은 `_TCAServiceDataBlockSQL.CrTableSQL` 실측 기준
 *   **`STDUnitSeq`(대문자 STD) + `StdUnitQty`(소문자 Std)** 로 **컬럼마다 케이싱이 다르다**.
 *   - [D1](Task 13)이 "전부 대문자"로 결론낸 이유: `.226` 개발DB는 **메타데이터 자체가 다르다**
 *     (`.226` CrTableSQL = `STDUnitQty` 대문자) + `.226` `_TPUORDPOReqItem`엔 NOT NULL 제약이 없어
 *     미매칭 NULL이 조용히 통과했다. 운영 `.206`에서만 NOT NULL 위반으로 발화(§12).
 *   - 따라서 **일괄 대/소문자 치환은 금지**다. 각 키는 `.206` 스키마와 1:1 대조로만 바꾼다.
 *   점프 출력(§1.1)/시트(§4.2)는 `STDUnitQty`(대문자)로 오므로 여기서 스키마 케이싱으로 **매핑**한다.
 *
 * 부가: (1) 화이트리스트 키만 선별해 필드 밀반입 차단(raw spread 금지), (2) dup-column 배열 접기,
 *       (3) 빈값(undefined/null/'')은 생략해 서버 optional 코어스에 위임, (4) 플래그 패딩 정규화.
 */
export function toWriteItem(row) {
  const src = row ?? {};
  const out = {};
  for (const k of WRITE_ITEM_KEYS) {
    const v = collapseDup(src[k]);
    if (v === undefined || v === null || v === '') continue;
    out[k] = v;
  }
  // [E3] 비대칭 케이싱을 스키마(.206)에 맞춰 방출: Seq=대문자 `STDUnitSeq` / Qty=소문자 `StdUnitQty`.
  // 입력은 점프출력(대문자 STDUnitQty)·조회출력(소문자 StdUnitQty) 양쪽 shape를 폴백 수용한다.
  const stdSeq = collapseDup(src.STDUnitSeq ?? src.StdUnitSeq);
  if (stdSeq !== undefined && stdSeq !== null && stdSeq !== '') out.STDUnitSeq = stdSeq;
  const stdQty = collapseDup(src.StdUnitQty ?? src.STDUnitQty);
  if (stdQty !== undefined && stdQty !== null && stdQty !== '') out.StdUnitQty = stdQty;
  // 플래그 패딩/'Y' 정규화 → '1'|'0' (write.ts coerce 엄격매치 뒤집힘 방지).
  for (const k of WRITE_FLAG_KEYS) if (k in out) out[k] = normalizeFlag(out[k]) ? '1' : '0';
  return out;
}
