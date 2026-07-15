// frontend/lib/bomHubBuyReqCodes.mjs
// BOMHub 일괄품의(FrmPDGroupStructureBuyReq_evdm, PgmSeq=2003497) 코드 상수 + 순수함수.
// 클라이언트/서버 공용 — DB 접근·네트워크 절대 금지 (Task 4/6의 기반 모듈).
// 근거: docs/erp-buyreq-web/probes/screen_2003497.md (2026-07-08 실측, 소스 전용 조사).
// 구조는 /bom-hub 자매 화면의 frontend/lib/bomHubCodes.mjs(불변성·순수함수)를 그대로 따른다.

/**
 * 구매진행상황 라디오 6종 (probe §2, `_TDAUMinor WHERE MajorSeq=2000279` 실측).
 * 소비 SP: evdm_SPDPBOMChkQuery(§1.3)의 @POStatus 스칼라 파라미터.
 * 주의(probe §1.2): 조회 SP `EVDM_SPDSpecOrderInfoQuery`는 이 필드를 받지 않는다 —
 * POStatus는 오직 evdm_SPDPBOMChkQuery(자재생산BOM 조회)에서만 소비된다.
 */
export const PO_STATUS_OPTIONS = [
  { value: 2000279001, label: '선택안함' },
  { value: 2000279002, label: '구매요청 미진행' },
  { value: 2000279003, label: '구매품의 미진행' },
  { value: 2000279004, label: '구매발주 미진행' },
  { value: 2000279005, label: '구매납품 미진행' },
  { value: 2000279006, label: '구매입고 미진행' },
];

/**
 * SSNew2(자재생산BOM) 그리드 컬럼 정의 — probe §3.1 실측 컬럼표를 소스로,
 * evdm_SPDPBOMChkQuery(§1.3) 최종 SELECT가 실제로 반환하는 필드만 채택한다.
 *
 * 제외 7종 (probe §3.1 교차검증 메모 — 그리드 정의엔 있으나 SP가 반환하지 않는
 * 편집용/타화면 템플릿 잔존 컬럼): Sel, Select, EBOMCheck, ChildRev, ParentRev, Price, Amt.
 * 이 중 `Sel`(품의점프)은 §3.2 Lua가 그리드 셀 속성으로 직접 제어하는 클라이언트 전용 컬럼이라
 * pickBomColumns가 빈 키를 만들지 않도록 데이터 컬럼에서 제외한다(§3.2 대응은 rowColor가 담당).
 *
 * 케이싱 정정: 그리드 시트 표기 `MrpYN` → SP 실제 반환은 `MRPYN`(probe §3.1 교차검증 메모).
 * pickBomColumns/UI 바인딩은 SP 출력 케이싱(`MRPYN`)을 기준으로 한다.
 *
 * 내부코드류(OrderInfoSeq/BizUnit/SpecSeq/SpecSerl/BomOrderSeq/BomOrderSerl/ProcSeq/AttrMfgSeq/
 * AssetSeq/UnitSeq/ItemSeq 등)는 probe가 "SP 미반환"으로 명시하지 않는 한 그대로 포함한다 —
 * 이 화면의 인라인 쓰기 3종(probe §4)이 라인 키(BomOrderSeq/BomOrderSerl 등)를 그대로 참조하므로
 * Task 4/6에서 필요할 수 있다. 컬럼 수는 하드코딩하지 않는다(probe 자체가 105 vs 104 실측 불일치를
 * 남겼음 — 개수 단언 대신 이 배열 자체가 계약이다).
 *
 * align: probe §3.1 CellType=1(숫자)만 'right', 그 외는 생략(좌측 기본, bomHubCodes.mjs의
 * kind==='num' 처리와 동일한 원칙). width는 probe §3.1에 ColWIdth 실측치가 없어 값을 지어내지
 * 않고 생략한다(인터페이스상 optional).
 */
export const BOM_GRID_COLS = [
  { key: 'SortKey', label: 'Sort', align: 'right' },
  { key: 'SpecDetailName', label: '관리그룹' },
  { key: 'SpecDetailNameK', label: '사양설명' },
  { key: 'ModelName', label: '제품명' },
  { key: 'SerialNo', label: '제작호기' },
  { key: 'PQty', label: '사양수량' },
  { key: 'BOMLevel', label: 'BOM레벨' },
  { key: 'Chknum', label: '항번' },
  { key: 'ParentPartNo', label: '모품번' },
  { key: 'ItemNo', label: '자재번호' },
  { key: 'Spec', label: '자재규격' },
  { key: 'Qty', label: '수량', align: 'right' },
  { key: 'POYn', label: '구매여부' },
  { key: 'AttrMfgSeqName', label: '제조속성' },
  { key: 'AttrMfgSeq', label: '제조속성내부코드' },
  { key: 'MRPYN', label: 'Mrp 진행여부' },
  { key: 'PORemark', label: '구매 비고' },
  { key: 'PDYn', label: '유상사급' },
  { key: 'NeedQty1', label: '소요수량', align: 'right' },
  { key: 'POReqQty', label: '요청진행수량', align: 'right' },
  { key: 'ApproReqQty', label: '품의진행수량', align: 'right' },
  { key: 'POQty', label: '발주진행수량', align: 'right' },
  { key: 'DelvQty', label: '납품진행수량', align: 'right' },
  { key: 'DelvInQty', label: '입고진행수량', align: 'right' },
  { key: 'MatYn', label: '원소재사용여부' },
  { key: 'UserName', label: '구매담당자' },
  { key: 'LeadTime', label: 'LeadTime', align: 'right' },
  { key: 'PurCustName', label: '거래처' },
  { key: 'StkQty', label: '현재고', align: 'right' },
  { key: 'PurPrice', label: '구매단가', align: 'right' },
  { key: 'IsStop', label: '구매중단' },
  { key: 'Stuff', label: '재질' },
  { key: 'ProcName', label: '공정' },
  { key: 'ParentProcName', label: '부모공정' },
  { key: 'ProdItemNo', label: '완성품번' },
  { key: 'ProcItemNo', label: '공정품번' },
  { key: 'ParentProcSeq', label: '부모공정내부코드', align: 'right' },
  { key: 'RequestDate', label: '구매계획일자' },
  { key: 'PlmYN', label: '생산BOM' },
  { key: 'LocationNo', label: 'LocationNo' },
  { key: 'PItemNo', label: '사양품번' },
  { key: 'InOutCheckYN', label: '투입여부' },
  { key: 'ItemName', label: '자재명' },
  { key: 'IsResQC', label: '검사대상' },
  { key: 'SupplyInfo', label: '수급속성' },
  { key: 'ConsignedMatYN', label: '무상사급' },
  { key: 'UnitName', label: '단위' },
  { key: 'AssetName', label: '최종수정자' },
  { key: 'ItemRemark', label: '최종수정일' },
  { key: 'MAXITEMNO', label: '자재번호최신' },
  { key: 'AssetSeq', label: '재고자산분류코드', align: 'right' },
  { key: 'UnitSeq', label: '단위내부코드', align: 'right' },
  { key: 'ItemSeq', label: '자재내부코드', align: 'right' },
  { key: 'PurAmt', label: '구매금액', align: 'right' },
  { key: 'CurrName', label: '통화' },
  { key: 'ControlNo', label: '그룹' },
  { key: 'OrderInfoSeq', label: 'OrderInfoSeq' },
  { key: 'BizUnit', label: 'BizUnit' },
  { key: 'SpecSeq', label: 'SpecSeq' },
  { key: 'SpecSerl', label: 'SpecSerl' },
  { key: 'BomOrderSeq', label: 'BomOrderSeq' },
  { key: 'BomOrderSerl', label: 'BomOrderSerl' },
  { key: 'ProcSeq', label: 'ProcSeq' },
  { key: 'AddPBOM', label: '생산BOM추가' },
  { key: 'MRemark', label: '자재팀비고' },
  { key: 'OrderQty', label: '총 소요수량', align: 'right' },
  { key: 'WorkOrderNo', label: '작업지시번호' },
  { key: 'OutProcReqQty', label: '자재출고요청수량', align: 'right' },
  { key: 'OutProcQty', label: '자재출고수량', align: 'right' },
  { key: 'POReqNo', label: '요청번호' },
  { key: 'POReqDate', label: '요청일자' },
  { key: 'POReqName', label: '요청담당자' },
  { key: 'ApproReqNo', label: '품의번호' },
  { key: 'ApproReqDate', label: '품의일자' },
  { key: 'ApproReqName', label: '품의담당자' },
  { key: 'PONo', label: '발주번호' },
  { key: 'PODate', label: '발주일자' },
  { key: 'POName', label: '발주담당자' },
  { key: 'DelvNo', label: '납품번호' },
  { key: 'DelvDate', label: '납품일자' },
  { key: 'DelvName', label: '납품담당자' },
  { key: 'DelvInNo', label: '입고번호' },
  { key: 'DelvInDate', label: '입고일자' },
  { key: 'DelvInName', label: '입고담당자' },
  { key: 'ItemInRemark', label: '자재등록비고' },
  { key: 'WHSeq', label: '창고코드', align: 'right' },
  { key: 'WHName', label: '창고명' },
  { key: 'IsStopUserSeq', label: '구매중단자코드' },
  { key: 'IsStopUserName', label: '구매중단자' },
  { key: 'IsStopRemark', label: '구매중단사유' },
  { key: 'RequestYN', label: '구매계획확인' },
  { key: 'ProcTypeName', label: 'POP 공정흐름명' },
  { key: 'RequestDateCnt', label: 'LeadTime-구매계획일' },
  { key: 'Color', label: '색상' },
  { key: 'InvoiceNo', label: '거래명세서번호' },
  { key: 'InvoiceQty', label: '거래명세서수량', align: 'right' },
  { key: 'InQty', label: '입고예정량', align: 'right' },
  { key: 'OutQty', label: '출고예정량', align: 'right' },
  { key: 'AtpQty', label: '가용재고량', align: 'right' },
  { key: 'PoSuaQty', label: '발주권고량', align: 'right' },
  { key: 'MatProcName', label: '자재관리공정' },
  { key: 'MatProcSeq', label: '불출공정코드' },
];

/**
 * 기본 표시 컬럼 (Col 1~12의 핵심 컬럼, probe §3.1 낮은 Col번호 순).
 * 나머지는 Task 6 UI의 컬럼리스트에서 선택적으로 추가하는 구조를 상정(bomHubCodes.mjs의
 * DEFAULT_GRID_KEYS와 동일 패턴).
 */
export const DEFAULT_BOM_KEYS = [
  'SortKey', 'SpecDetailName', 'SpecDetailNameK', 'ModelName', 'SerialNo',
  'PQty', 'BOMLevel', 'Chknum', 'ParentPartNo', 'ItemNo', 'Spec', 'Qty', 'POYn',
];

/**
 * 제품/수주정보(SS1) 그리드 데이터 컬럼 — probe §1.2 `EVDM_SPDSpecOrderInfoQuery` 출력 매핑.
 * 다중 선택 체크박스는 SP가 값을 주지 않는 UI 전용 선두열이라(Task 6에서 렌더) 포함하지 않는다
 * (bomHubCodes.mjs가 Sel/Select류 클라이언트 전용 컬럼을 데이터 컬럼에서 제외하는 것과 동일 원칙).
 */
export const PRODUCT_COLS = [
  { key: 'ModelName', label: '제품명' },
  { key: 'SerialNo', label: '제작호기' },
  { key: 'SpecDate', label: '수주일자' },
  { key: 'SalesArea', label: '판매지역' },
  { key: 'TargetDvDate', label: '출하목표일' },
  { key: 'DvDate', label: '출하일' },
  { key: 'Qty', label: '출하대수' },
];

/**
 * 초기 필터값.
 * - poStatus: 2000279001(선택안함) — probe §2 `fltPOStatus` 컨트롤의 DefaultValue 실측.
 * - bizUnit: 0 — probe §1.1 `Evdm_SPDSpecMQuery`가 `@BizUnit=0`을 "필터 없음(전체)"으로
 *   해석하는 실측 로직에 맞춘 값(사용자가 이후 화면에서 선택).
 * - inOutCheckYN: '0' — probe §1.2가 `@InOutCheckYN='0'`을 "필터 없음(전체 표시)"으로 처리함을
 *   확인했으나, 이 컨트롤 자체의 DefaultValue는 probe에 실측되어 있지 않다(§2처럼 컨트롤 표
 *   실측 없음) — 안전측(필터 없음) 기본값으로 채택, 실측 아님을 명시.
 */
export const DEFAULTS = {
  bizUnit: 0,
  poStatus: 2000279001,
  inOutCheckYN: '0',
};

/** SP 반환 nchar 플래그('1'/1/'Y' 등) → boolean. */
export function normalizeFlag(v) {
  const s = String(v ?? '').trim();
  return s === '1' || s.toUpperCase() === 'Y';
}

const BOM_GRID_KEYS = new Set(BOM_GRID_COLS.map((c) => c.key));

/** 원 recordset 행 → BOM_GRID_COLS에 정의된 키만 선별(그 외는 버림). */
export function pickBomColumns(row) {
  const out = {};
  for (const key of BOM_GRID_KEYS) out[key] = row[key] ?? null;
  return out;
}

/**
 * 행 배경색 규칙 — probe §3.2 Lua(ExecuteSeq=7) 이식. `POYn`에만 키잉된다(POStatus 아님 — 확정).
 *   POYn === '0' → -136743(Spread ARGB) → '#FDE9D9'(비구매대상 행)
 *   POYn === '1' → -10027111(Spread ARGB) → '#66FF99'(구매대상 행)
 *   그 외(빈값/미확정) → null(배경색 없음)
 * 범위 제한(§3.2 전체 Lua 중 이 함수가 담당하는 부분만): 반환값은 "행 배경색"뿐이다.
 * §3.2의 나머지(Fqty/InQty에 따른 -103 노랑·-1 흰색, IsStop/AddPBOM/MrpYN에 따른 `Sel` 셀
 * 읽기전용 토글)는 `Sel` 컬럼 단위 편집가능성 로직이라 여기서 다루지 않는다 — Task 6/10(UI)에서
 * 별도 구현.
 */
export function rowColor(row) {
  if (row?.POYn === '0') return '#FDE9D9';
  if (row?.POYn === '1') return '#66FF99';
  return null;
}

/**
 * ERP 그리드에서 체크박스(CellType=4)로 표시되는 데이터 플래그 컬럼 집합 — probe §3.1 시트열 실측.
 * 원본 화면은 이 컬럼들을 텍스트 '0'/'1'이 아니라 체크박스로 렌더한다 → 웹 조회모드도 동일하게
 * 읽기전용 체크박스로 표현(값 = normalizeFlag). 편집(쓰기 게이트 ON)은 별도 로직(BomGrid FLAG_EDIT).
 * 제외: `Sel`(품의점프)은 그리드 선두의 별도 선택 컬럼(데이터 컬럼 아님), `Select`은 SP 미반환 템플릿 잔재.
 * 전 키는 BOM_GRID_COLS에 존재해야 함(테스트가 드리프트 가드).
 */
export const FLAG_COLS = new Set([
  'POYn',          // 구매여부
  'PDYn',          // 유상사급
  'MatYn',         // 원소재사용여부
  'MRPYN',         // Mrp 진행여부
  'IsStop',        // 구매중단
  'PlmYN',         // 생산BOM
  'InOutCheckYN',  // 투입여부
  'IsResQC',       // 검사대상
  'ConsignedMatYN',// 무상사급
  'AddPBOM',       // 생산BOM추가
  'RequestYN',     // 구매계획확인
]);

/** Sel(품의점프) 자격 — probe §3.2 Lua 이식. 플래그는 normalizeFlag(패딩 내성). */
export function selEligible(row) {
  if (!row) return false;
  if (!normalizeFlag(row.POYn)) return false;
  if (normalizeFlag(row.IsStop) || normalizeFlag(row.AddPBOM) || normalizeFlag(row.MRPYN)) return false;
  const orderQty = Number(row.OrderQty) || 0;
  if (orderQty - (Number(row.ApproReqQty) || 0) <= 0) return false;   // Fqty
  if (orderQty - (Number(row.DelvInQty) || 0) <= 0) return false;     // InQty
  return true;
}
