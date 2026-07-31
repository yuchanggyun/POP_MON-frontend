// frontend/lib/matOut.mjs
// 자재관리 > 자재출고 — 조회 3화면 웹 전환 데이터 레이어 (READ-ONLY).
//
// 원본(제뉴인) ↔ 웹 매핑
//   5369 자재출고요청조회          → _SPDMMOutReqListQuery       (svc 4594 m1, DataBlock1)
//   1037 자재출고요청품목조회(생산) → _SPDMMOutReqItemListQuery   (svc 3027 m1, DataBlock1)
//   1039 자재출고조회(자재별)      → _SPDMMOutProcItemListQuery  (svc 3083 m1, DataBlock1)
//   ── 2차 (2026-07-29) ──
//   4013 자재출고조회(품목별)      → _SPDMMOutProcItemGoodQuery  (svc 3533 m1, DataBlock1)
//   1036 자재출고요청품목조회(외주) → _SPDOSPMatDelvReqListQuery  (svc 2330 m1, DataBlock1)
//   4544 작업지시별자재조회        → _SPDSFCMatProgressListQuery (svc 4111 m1, DataBlock1)
//
// 안전 규율
//   - SP는 lib/ksXml.mjs SP_WHITELIST 등록분만 EXEC (재귀 DML-0 감사 통과분).
//   - 조회조건은 아래 FIELD_SPEC 화이트리스트를 통과한 키만 봉투에 실린다(임의 필드 주입 차단).
//   - 날짜는 NCHAR(8) 'YYYYMMDD' 고정. 빈 값이면 SP가 전기간으로 확장되므로 필수로 강제한다.
//   - SP에 ORDER BY가 없는 화면은 FIELD_SPEC.sort 로 정렬을 확정한 뒤 절단한다(아래 sortRows).
import { execQuerySp } from './ksXml.mjs';

/**
 * 최대 행수 — 초과분은 잘라내고 truncated=true로 알린다. 화면별 override는 FIELD_SPEC.maxRows.
 *
 * 2026-07-29 사장 지시로 3,000 → **20,000** 통일.
 * 3,000으로는 4544가 7일 조회도 절단됐고(실측), 1037도 1개월이면 절단 구간이다.
 * 절단은 정렬 확정 후에 일어나므로(sortRows) **잘리는 행이 매번 바뀌지는 않는다.**
 */
export const MAX_ROWS = 20_000;

/** 기본 조회기간 상한(일). 화면별 override는 FIELD_SPEC.maxRangeDays. */
export const MAX_RANGE_DAYS = 366;

/**
 * 기본 SP 실행 상한(ms). 초과 시 `req.cancel()`로 **서버측 실행까지** 중단한다.
 * 조회조건 검증은 "입력이 얼마나 넓은가"만 보는데 실제 비용은 데이터 분포가 정한다 —
 * 분포에 의존하지 않는 방어선이 하나는 있어야 한다.
 */
export const DEFAULT_TIMEOUT_MS = 30_000;

const YMD = /^\d{8}$/;

/** 화면별 상한 — 전부 운영(:3000) 실측 근거. 측정: 2026-07-29 16:2x, 기간 2026-07. */
export function limitsFor(spec) {
  return {
    maxRows: spec.maxRows ?? MAX_ROWS,
    maxRangeDays: spec.maxRangeDays ?? MAX_RANGE_DAYS,
    timeoutMs: spec.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  };
}

/** 'YYYYMMDD' 두 개의 일수 차 + 1 (양끝 포함) */
export function rangeDays(from, to) {
  const d = (s) => Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6));
  return Math.floor((d(to) - d(from)) / 86_400_000) + 1;
}

/** 조회조건 화이트리스트. type: 'ymd' | 'int' | 'text' */
export const FIELD_SPEC = {
  reqList: {
    sp: '_SPDMMOutReqListQuery',
    dateFrom: 'ReqDate',
    dateTo: 'ReqDateTo',
    fields: {
      ReqDate: 'ymd', ReqDateTo: 'ymd', OutReqNo: 'text', DeptSeq: 'int', EmpSeq: 'int',
      CustSeq: 'int', ProgStatus: 'int', UseType: 'int', FactUnit: 'int',
      WorkDateTo: 'ymd', ProdPlanNo: 'text', WorkOrderNo: 'text', ProdReqNo: 'text',
    },
  },
  reqItemList: {
    sp: '_SPDMMOutReqItemListQuery',
    dateFrom: 'ReqDate',
    dateTo: 'ReqDateTo',
    fields: {
      ReqDate: 'ymd', ReqDateTo: 'ymd', OutReqNo: 'text', DeptSeq: 'int', EmpSeq: 'int',
      WorkOrderNo: 'text', ProcName: 'text', WorkDate: 'ymd', WorkDateTo: 'ymd',
      ItemName: 'text', ItemNo: 'text', UseType: 'int', IsReturn: 'text', FactUnit: 'int',
      PJTName: 'text', PJTNo: 'text', PJTTypeSeq: 'int', InWHSeq: 'int', OutWHSeq: 'int',
      ProdPlanNo: 'text', WorkCenterSeq: 'int', WorkCenterName: 'text', MatOutType: 'int',
    },
  },
  procItemList: {
    sp: '_SPDMMOutProcItemListQuery',
    dateFrom: 'MatOutDate',
    dateTo: 'MatOutDateTo',
    fields: {
      MatOutDate: 'ymd', MatOutDateTo: 'ymd', FactUnit: 'int', MatOutNo: 'text',
      EmpSeq: 'int', EmpName: 'text', ItemName: 'text', ItemNo: 'text', PJTName: 'text',
      WorkOrderNo: 'text', UseType: 'int', OutWHSeq: 'int', InWHSeq: 'int',
      MatOutType: 'int', ProdPlanNo: 'text', OutReqNo: 'text', AssetSeq: 'int',
      WorkCenterSeq: 'int', ItemLotNo: 'text',
    },
  },

  // ── 2차 전환 3종 (2026-07-29) — 계약은 .206 원본 SP 원문 실측 ────────────────
  procGoodList: {
    sp: '_SPDMMOutProcItemGoodQuery',
    dateFrom: 'MatOutDate',
    dateTo: 'MatOutDateTo',
    // 운영 실측(2026-07): 3일 206행/1.5초 · 14일 461행/1.6초 · 31일 2,989행/1.6초.
    // 시간은 기간에 거의 무반응이고 행수만 는다. 상한은 공통 20,000으로 충분하다.
    // 원본 SP에 ORDER BY가 없다 → 무순 결과를 그대로 자르면 **임의의 행이 유실**된다.
    // 절단 전에 여기서 순서를 확정한다.
    sort: ['MatOutDate', 'MatOutNo', 'MatOutSeq', 'WorkOrderNo', 'GoodItemNo', 'AssyItemNo'],
    fields: {
      MatOutDate: 'ymd', MatOutDateTo: 'ymd', FactUnit: 'int', EmpSeq: 'int',
      EmpName: 'text', UseType: 'int', MatOutType: 'int',
      // ⚠ 원문 필드명이 `WorkOrderNo` 가 아니라 `WorkOrderNo_Q` 다(OPENXML WITH 실측).
      //   다른 이름으로 실으면 OPENXML이 조용히 무시해 조건이 안 걸린다.
      WorkOrderNo_Q: 'text',
    },
  },
  ospMatDelvReqList: {
    sp: '_SPDOSPMatDelvReqListQuery',
    // 기간 축이 «외주발주일»이라 필드명이 다른 화면과 다르다(PODateFr/PODateTo).
    dateFrom: 'PODateFr',
    dateTo: 'PODateTo',
    // 원본 SP에 `ORDER BY M.OSPPONO` 가 있다 → 재정렬 금지(원화면 표시 순서 보존).
    sort: null,
    fields: {
      PODateFr: 'ymd', PODateTo: 'ymd', FactUnit: 'int', PONo: 'text',
      WorkOrderNo: 'text', CustSeq: 'int', DeptSeq: 'int', EmpSeq: 'int', ImpType: 'int',
      MatItemName: 'text', MatItemNo: 'text', MatSpec: 'text',
      AssyItemNo: 'text', AssyItemName: 'text', AssySpec: 'text',
      DelvDueDate: 'ymd', DelvDueDateTo: 'ymd', ProdPlanNo: 'text', ProgStatus: 'int',
      // ⚠ 선언은 돼 있으나 살아있는 SQL에서 쓰이지 않는 3종은 **의도적으로 제외**한다:
      //   POType(미사용) · EmpName/DeptName(주석 처리 — 부서·사원은 Seq로만 걸린다).
      //   노출하면 "걸었는데 안 걸러졌다"는 오독을 만든다.
    },
  },
  sfcMatProgressList: {
    sp: '_SPDSFCMatProgressListQuery',
    // 원화면 DefaultValue가 붙은 축이 «작업지시일»이다(txtWorkOrderDate=YMFD/To=YMD).
    // «작업일»(WorkDate/WorkDateTo)은 보조 조건으로 아래 fields에 열어 둔다.
    dateFrom: 'WorkOrderDate',
    dateTo: 'WorkOrderDateTo',
    // ★ 이 그룹에서 가장 비싼 화면 — 운영 실측(2026-07):
    //     3일 1,526행/1.1초 · 7일 3,000행(절단)/4.0초 · 14일 5.9초 · 21일 9.0초 · 31일 28.2초
    //   기본 3,000행으로는 **7일 조회도 절단**돼 사실상 못 쓴다 → 20,000으로 올린다.
    //   비용의 정체는 중첩 `_SLGGetInOutStock`(재고 산출)이며 웹 전환으로 생긴 지연이 아니다
    //   (원화면도 같은 SP를 부른다). SP 튜닝은 1:1 재현 원칙상 하지 않는다.
    //   기간 상한은 원화면 기본값(당월 1일~오늘 = 최대 31일)에 맞춘다.
    maxRangeDays: 31,
    timeoutMs: 45_000,
    sort: ['WorkOrderDate', 'WorkOrderNo', 'WorkOrderSeq', 'WorkOrderSerl', 'MatItemNo', 'ItemSeq'],
    fields: {
      WorkOrderDate: 'ymd', WorkOrderDateTo: 'ymd', WorkDate: 'ymd', WorkDateTo: 'ymd',
      FactUnit: 'int', WorkOrderNo: 'text', WorkCenterSeq: 'int', WorkCenterName: 'text',
      GoodItemName: 'text', GoodItemNo: 'text', GoodItemSpec: 'text', ProcName: 'text',
      DeptSeq: 'int', DeptName: 'text', AddType: 'int',
      MatItemName: 'text', MatItemNo: 'text', MatItemSpec: 'text', ProgressStatus: 'int',
    },
  },
};

/**
 * 표시 컬럼 정의 — 원본 화면 그리드 성격에 맞춘 노출 순서/한글 라벨.
 * num=우측정렬 수량·금액, ymd=YYYYMMDD 날짜 표시 변환 대상.
 */
export const COLUMNS = {
  reqList: [
    // internal=응답에는 싣고 표에는 감춘다. 요청 상세(2002642)로 넘어갈 때 키가 필요한데
    // `_SPDMMOutReqQuery` 는 **OutReqSeq 만** 받는다(OutReqNo 는 OPENXML WITH 에 없어 조용히 무시된다).
    { key: 'OutReqSeq', label: '출고요청내부코드', internal: true },
    { key: 'ProgStatusName', label: '진행상태' },
    { key: 'FactUnitName', label: '생산사업장' },
    { key: 'ReqDate', label: '요청일', ymd: true },
    { key: 'OutReqNo', label: '요청번호' },
    { key: 'DeptName', label: '요청부서' },
    { key: 'EmpName', label: '요청자' },
    { key: 'CustName', label: '외주거래처' },
    { key: 'UseTypeName', label: '출고구분' },
    { key: 'WorkOrderNo', label: '작업지시번호' },
    { key: 'AssyItemNo', label: '모품목번호' },
    { key: 'AssyItemName', label: '모품목명' },
    { key: 'AssyItemSpec', label: '모품목규격' },
    { key: 'ProcName', label: '공정' },
    { key: 'AssyQty', label: '지시수량', num: true },
    { key: 'AssyProgQty', label: '진행수량', num: true },
    { key: 'ItemNo', label: '자재번호' },
    { key: 'ItemName', label: '자재명' },
    { key: 'ItemSpec', label: '자재규격' },
    { key: 'UnitName', label: '단위' },
    { key: 'Qty', label: '요청수량', num: true },
    { key: 'ProgQty', label: '출고수량', num: true },
    { key: 'ProdPlanNo', label: '생산계획번호' },
    { key: 'ProdReqNo', label: '생산의뢰번호' },
    { key: 'Remark', label: '비고' },
  ],
  reqItemList: [
    { key: 'FactUnitName', label: '생산사업장' },
    { key: 'ReqDate', label: '요청일', ymd: true },
    { key: 'OutReqNo', label: '요청번호' },
    { key: 'DeptName', label: '요청부서' },
    { key: 'EmpName', label: '요청자' },
    { key: 'UseTypeName', label: '출고구분' },
    { key: 'MatOutTypeName', label: '출고유형' },
    { key: 'WorkOrderNo', label: '작업지시번호' },
    { key: 'WorkDate', label: '작업일', ymd: true },
    { key: 'AssyItemNo', label: '모품목번호' },
    { key: 'AssyItemName', label: '모품목명' },
    { key: 'ProcName', label: '공정' },
    { key: 'WorkCenterName', label: '워크센터' },
    { key: 'OrderQty', label: '지시수량', num: true },
    { key: 'ItemNo', label: '자재번호' },
    { key: 'ItemName', label: '자재명' },
    { key: 'Spec', label: '규격' },
    { key: 'UnitName', label: '단위' },
    { key: 'Qty', label: '요청수량', num: true },
    { key: 'ProgQty', label: '출고수량', num: true },
    { key: 'LeftQty', label: '미출고수량', num: true },
    { key: 'StockQty', label: '재고수량', num: true },
    { key: 'OutWHName', label: '출고창고' },
    { key: 'InWHName', label: '입고창고' },
    { key: 'PJTNo', label: '프로젝트번호' },
    { key: 'PJTName', label: '프로젝트' },
    { key: 'ProdPlanNo', label: '생산계획번호' },
    { key: 'CustName', label: '거래처' },
    { key: 'Remark', label: '비고' },
  ],
  procItemList: [
    { key: 'FactUnitName', label: '생산사업장' },
    { key: 'MatOutDate', label: '출고일', ymd: true },
    { key: 'MatOutNo', label: '출고번호' },
    { key: 'EmpName', label: '출고자' },
    { key: 'OutWHName', label: '출고창고' },
    { key: 'InWHName', label: '입고창고' },
    { key: 'WorkOrderNo', label: '작업지시번호' },
    { key: 'AssyItemNo', label: '모품목번호' },
    { key: 'AssyItemName', label: '모품목명' },
    { key: 'ProcName', label: '공정' },
    { key: 'WorkCenterName', label: '워크센터' },
    { key: 'OrderQty', label: '지시수량', num: true },
    { key: 'ItemNo', label: '자재번호' },
    { key: 'ItemName', label: '자재명' },
    { key: 'Spec', label: '규격' },
    { key: 'UnitName', label: '단위' },
    { key: 'MatReqQty', label: '요청수량', num: true },
    { key: 'ItemQty', label: '출고수량', num: true },
    { key: 'RemainQty', label: '잔량', num: true },
    { key: 'Price', label: '단가', num: true },
    { key: 'Amt', label: '금액', num: true },
    { key: 'ItemLotNo', label: 'LotNo' },
    { key: 'OutReqNo', label: '출고요청번호' },
    { key: 'AssetName', label: '품목자산분류' },
    { key: 'PJTNo', label: '프로젝트번호' },
    { key: 'PJTName', label: '프로젝트' },
    { key: 'ProdPlanNo', label: '생산계획번호' },
    { key: 'MatRemark', label: '비고' },
  ],

  // ── 2차 전환 3종 ─────────────────────────────────────────────────────────
  // 내부코드 컬럼(MatOutSeq·OSPPOSeq·WorkOrderSeq·ItemSeq 등)은 원화면과 동일하게 표시에서 제외한다.
  procGoodList: [
    { key: 'FactUnitName', label: '생산사업장' },
    { key: 'MatOutDate', label: '출고일', ymd: true },
    { key: 'MatOutNo', label: '출고번호' },
    { key: 'EmpName', label: '출고자' },
    { key: 'UseTypeName', label: '출고용도' },
    { key: 'MatOutTypeName', label: '출고유형' },
    { key: 'OutWHName', label: '출고장소' },
    { key: 'InWHName', label: '입고장소' },
    { key: 'WorkOrderNo', label: '작업지시번호' },
    { key: 'GoodItemNo', label: '제품번호' },
    { key: 'GoodItemName', label: '제품명' },
    // ⚠ 원화면 그리드 Title이 뒤바뀌어 있다(_TCAPgmSheets 실측):
    //   AssyItemName 컬럼에 '공정품번', AssyItemNo 컬럼에 '공정품명' 이 붙어 있다.
    //   필드명이 곧 의미(No=번호 / Name=명)이므로 웹은 **바로잡은 라벨**을 쓴다.
    { key: 'AssyItemNo', label: '공정품번' },
    { key: 'AssyItemName', label: '공정품명' },
    { key: 'AssyItemSpec', label: '공정품규격' },
    { key: 'AssyUnitName', label: '공정품단위' },
    { key: 'Qty', label: '출고량', num: true },
    { key: 'Remark', label: '비고' },
  ],
  ospMatDelvReqList: [
    // ⚠ 원본 그리드는 FactUnitName(생산사업장)·Amt(미출고금액)를 정의하지만 **SP 결과셋(44컬럼)에 없다**
    //   — 케이싱 변형도 없음(실행 결과 전수 확인). 사업장은 코드(FactUnit)만 돌아오고 명칭 컬럼이 없어
    //   표시에서 제외한다(1037의 ProgStatus 코드-only 제외와 동일 판단). 금액은 Price만 노출.
    //   근거: .tmp/matout-liveness/envelope_verify.py 실행 결과
    { key: 'PODate', label: '외주발주일', ymd: true },
    { key: 'OSPPONo', label: '외주발주번호' },
    // 원본은 체크박스 셀(CellType=4)이라 1/0을 그대로 보이면 읽기 어렵다 → bool 표시로 변환.
    { key: 'IsCfm', label: '확정', bool: true },
    { key: 'ProgStatusName', label: '진행상태' },
    { key: 'IsStop', label: '중단', bool: true },
    { key: 'CustName', label: '외주거래처' },
    { key: 'DeptName', label: '발주부서' },
    { key: 'EmpName', label: '발주담당자' },
    { key: 'WorkOrderNo', label: '작업지시번호' },
    { key: 'AssyItemNo', label: '외주품번' },
    { key: 'AssyItemName', label: '외주품명' },
    { key: 'AssySpec', label: '외주규격' },
    { key: 'AssyUnitName', label: '단위' },
    { key: 'MatItemNo', label: '자재번호' },
    { key: 'MatItemName', label: '자재명' },
    { key: 'MatSpec', label: '자재규격' },
    { key: 'MatUnitName', label: '자재단위' },
    { key: 'ReqQty', label: '출고요청수량', num: true },
    { key: 'DelvedQty', label: '출고수량', num: true },
    { key: 'NotDelvedQty', label: '미출고수량', num: true },
    { key: 'StockQty', label: '외주처재고', num: true },
    { key: 'OutWHStockQty', label: '출고창고현재고', num: true },
    { key: 'StdUnitName', label: '기준단위' },
    { key: 'StdUnitQty', label: '기준단위수량', num: true },
    { key: 'DelvDueDate', label: '출고예정일', ymd: true },
    { key: 'Price', label: '단가', num: true },
    { key: 'ProdPlanNo', label: '생산계획번호' },
    { key: 'Remark', label: '비고' },
  ],
  sfcMatProgressList: [
    { key: 'FactUnitName', label: '생산사업장' },
    { key: 'WorkOrderDate', label: '작업지시일', ymd: true },
    { key: 'WorkOrderNo', label: '작업지시번호' },
    { key: 'WorkTypeName', label: '작업구분' },
    { key: 'ProgressStatusName', label: '진행상태' },
    { key: 'DeptName', label: '생산부서' },
    { key: 'WorkCenterName', label: '워크센터' },
    { key: 'GoodItemNo', label: '제품번호' },
    { key: 'GoodItemName', label: '제품명' },
    { key: 'GoodItemSpec', label: '제품규격' },
    { key: 'ProcName', label: '공정' },
    // ⚠ 원본 그리드(_TCAPgmSheets)는 AssyItemNo/Name/Spec · PJTNo/PJTName/WBSName · AddType 을
    //   정의하지만 **SP가 그 컬럼을 만들지 않는다** — 운영·개발 SP 본문 모두 등장 0회이고,
    //   실행 결과셋(42컬럼)에도 없다. 표시하면 영구 공백 열이 되므로 제외한다.
    //   (프로젝트는 IsPjt/PjtSeq 코드만 나오고 명칭 컬럼이 없다. AddType 은 입력 파라미터 @AddType 전용.)
    //   근거: .tmp/matout-liveness/envelope_verify.py 실행 결과 + SP 본문 검색
    { key: 'ProdUnitName', label: '생산단위' },
    { key: 'OrderQty', label: '지시수량', num: true },
    { key: 'WorkDate', label: '작업일', ymd: true },
    { key: 'ProdQty', label: '생산수량', num: true },
    { key: 'MatItemNo', label: '자재번호' },
    { key: 'MatItemName', label: '자재명' },
    { key: 'MatItemSpec', label: '자재규격' },
    { key: 'MatUnitName', label: '단위' },
    { key: 'NeedQty', label: '소요량', num: true },
    { key: 'ReqQty', label: '출고요청수량', num: true },
    { key: 'OutQty', label: '출고수량', num: true },
    { key: 'InputQty', label: '투입수량', num: true },
    { key: 'ReqStatus', label: '출고요청진행' },
    { key: 'OutStatus', label: '출고진행' },
    { key: 'InputStatus', label: '투입진행' },
    { key: 'WHName', label: '현장창고' },
    { key: 'STDStockQty', label: '현장창고재고', num: true },
  ],
};

/** nchar 고정폭 컬럼의 꼬리 공백을 제거한다(원본 SP가 NCHAR로 패딩해 내보내는 값 대응). */
export function trimValue(v) {
  return typeof v === 'string' ? v.replace(/\s+$/, '') : v;
}

/**
 * 조회조건을 화이트리스트로 정규화해 봉투 필드를 만든다.
 * @throws {Error} 날짜 형식 위반 / 필수 기간 누락
 */
export function buildFields(kind, query = {}) {
  const spec = FIELD_SPEC[kind];
  if (!spec) throw new Error(`unknown kind: ${kind}`);

  const from = String(query[spec.dateFrom] ?? '').trim();
  const to = String(query[spec.dateTo] ?? '').trim();
  if (!YMD.test(from) || !YMD.test(to)) {
    throw new Error(`${spec.dateFrom}/${spec.dateTo}는 YYYYMMDD 8자리 필수`);
  }
  if (from > to) throw new Error('시작일이 종료일보다 늦습니다');
  const { maxRangeDays } = limitsFor(spec);
  const days = rangeDays(from, to);
  if (days > maxRangeDays) {
    throw new Error(`조회기간은 최대 ${maxRangeDays}일입니다 (요청 ${days}일)`);
  }

  const out = {};
  for (const [key, type] of Object.entries(spec.fields)) {
    const raw = query[key];
    if (raw === undefined || raw === null || String(raw).trim() === '') continue;
    const v = String(raw).trim();
    if (type === 'ymd') {
      if (!YMD.test(v)) throw new Error(`${key}는 YYYYMMDD 8자리여야 합니다`);
      out[key] = v;
    } else if (type === 'int') {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 0) throw new Error(`${key}는 0 이상 정수여야 합니다`);
      if (n === 0) continue; // 0 = 전체 (SP 기본 분기와 동일)
      out[key] = String(n);
    } else {
      out[key] = v.slice(0, 200);
    }
  }
  return out;
}

/**
 * SP에 ORDER BY가 없는 화면의 결과를 결정적으로 정렬한다.
 *
 * 왜 필요한가: 무순 결과를 MAX_ROWS로 자르면 **어떤 행이 잘릴지가 실행계획에 좌우된다.**
 * 같은 조건으로 두 번 조회하면 다른 행이 나올 수 있고, 사용자는 그걸 알 방법이 없다.
 * 정렬은 반드시 **절단 전 원본 행**에 적용한다 — 정렬키에 표시 컬럼이 아닌 내부코드가 섞여 있다.
 *
 * spec.sort 가 null/undefined 면 SP 내부 ORDER BY를 신뢰해 원래 순서를 보존한다.
 */
export function sortRows(spec, rows) {
  const keys = spec?.sort;
  if (!Array.isArray(keys) || keys.length === 0) return rows;
  // null·undefined·빈문자를 **하나의 «빈 값» 버킷**으로 묶는다.
  // 따로 다루면 (null, undefined) 비교에서 양쪽 다 -1을 반환해 반대칭성이 깨지고,
  // 정렬 결과가 입력 순서에 좌우된다 → 매 조회마다 다른 행이 잘린다.
  const empty = (v) => v === null || v === undefined || String(v).trim() === '';
  const cmp = (a, b) => {
    for (const k of keys) {
      const x = a[k], y = b[k];
      const xe = empty(x), ye = empty(y);
      if (xe && ye) continue;
      if (xe) return -1;
      if (ye) return 1;
      if (x === y) continue;
      const nx = Number(x), ny = Number(y);
      const bothNum = Number.isFinite(nx) && Number.isFinite(ny)
        && String(x).trim() !== '' && String(y).trim() !== '';
      const d = bothNum ? nx - ny : String(x).localeCompare(String(y), 'ko-KR');
      if (d !== 0) return d;
    }
    return 0;
  };
  return [...rows].sort(cmp);
}

/** SP 결과행을 표시 컬럼만 남기고 정규화한다. */
export function projectRows(kind, rows) {
  const cols = COLUMNS[kind];
  return rows.map((r) => {
    const o = {};
    for (const c of cols) o[c.key] = trimValue(r[c.key] ?? null);
    return o;
  });
}

/** 수량/금액 컬럼 합계 — 화면 하단 합계행용. */
export function sumColumns(kind, rows) {
  const totals = {};
  for (const c of COLUMNS[kind]) {
    if (!c.num) continue;
    totals[c.key] = rows.reduce((a, r) => a + (Number(r[c.key]) || 0), 0);
  }
  return totals;
}

/**
 * 조회 실행. 원본 화면과 동일 봉투로 SP를 EXEC 한다.
 * @returns {Promise<{columns: object[], rows: object[], totals: object, rowCount: number, truncated: boolean}>}
 */
export async function queryMatOut(pool, kind, query = {}) {
  const spec = FIELD_SPEC[kind];
  if (!spec) throw new Error(`unknown kind: ${kind}`);
  const fields = buildFields(kind, query);
  const { maxRows, timeoutMs } = limitsFor(spec);
  const raw = await execQuerySp(pool, spec.sp, fields, { timeoutMs });
  // ★ 정렬 → 절단 순서를 지킨다. 뒤바꾸면 무순 결과에서 임의의 행이 잘린다.
  const ordered = sortRows(spec, raw);
  const truncated = ordered.length > maxRows;
  const rows = projectRows(kind, truncated ? ordered.slice(0, maxRows) : ordered);
  return {
    columns: COLUMNS[kind],
    rows,
    totals: sumColumns(kind, rows),
    rowCount: rows.length,
    truncated,
    maxRows,
  };
}
