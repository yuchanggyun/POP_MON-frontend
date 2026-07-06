// frontend/lib/bomHubCodes.mjs
// BOMHub 조회 코드 상수 + 정규화 순수함수 — 클라이언트/서버 공용 (DB 의존 절대 금지).
// 코드값은 2026-07-06 .206 SP 소스 실측 (docs/superpowers/specs/2026-07-06-bomhub-web-viewer-design.md).

/** 구매진행상황 라디오 (evdm_SPDPBOMALLQuery @POStatus 분기 실측) */
export const PO_STATUS = [
  { value: 2000279001, label: '선택안함' },
  { value: 2000279002, label: '구매요청 미진행' },
  { value: 2000279003, label: '구매품의 미진행' },
  { value: 2000279004, label: '구매발주 미진행' },
  { value: 2000279005, label: '구매납품 미진행' },
  { value: 2000279006, label: '구매입고 미진행' },
];

/**
 * 원본 ERP 그리드 전체 컬럼 정의 (Task 8, 2026-07-06 실측).
 * 정본: `_TCAPgmSheets`(PgmSeq=2003435, ControlSeq=1239=SSNew2) 117개 컬럼을 ColSeq 오름차순 순회,
 * 아래 2개 제외 규칙만 적용한 97개 — 나머지 전부 표시 (docs 없음, task-8-brief.md §B 근거):
 *   규칙1(SP 미반환·편집용/타조회용): Sel, Select, EBOMCheck, Price, Amt, ChildRev, ParentRev
 *   규칙2(내부코드류·원본에서도 우측 끝 관리용): AttrMfgSeq, IOChkUserSeq, ParentProcSeq, AssetSeq,
 *     UnitSeq, ItemSeq, OrderInfoSeq, BizUnit, SpecSeq, SpecSerl, BomOrderSeq, BomOrderSerl, ProcSeq
 * 케이싱 정정: 시트 표기 `MrpYN` → SP 실제 반환 `MRPYN` (2026-07-06 EAP36/2026_002 실DB 확인).
 * kind: num(CellType1,우측정렬+콤마) / flag(CellType4,●/○) / ymd(CellType6,yyyymmdd→yyyy-mm-dd)
 *       / iochkdate(IOChkDate 전용 — 실측 결과 CellType6이지만 실제 컬럼은 datetime, 아래 참조)
 *       / text(CellType0/2, 그 외 전부)
 * width: Math.round(원본 ColWIdth * 1.6), 최소 40px (Task 8 §B 규칙5). 원본 ColWIdth가 모두 30 이상이라
 *   실측 데이터에서는 40px 하한이 실제로 발동하지 않음 — 향후 시트 변경 대비 방어적으로 유지.
 *
 * IOChkDate 형식 실측 근거 (2026-07-06, OrderInfoSeq=457/ERL33CW/2025_001, 6,725~7,027행 조회):
 *   실제 테이블 `Evdm_TPDSpecBomOrderMatInfo.IOChkDate`는 SQL `datetime` 컬럼(RequestDate 등의
 *   8자리 yyyymmdd 문자열과 다름) — mssql 드라이버가 Date 인스턴스로 반환하고, Next.js API가
 *   JSON 직렬화하면 ISO 8601 문자열(예: "2025-10-16T12:20:11.373Z")로 전달된다. 따라서 일반
 *   normalizeYmd(8자리 숫자 전제)가 아닌 별도 normalizeIsoDate로 처리한다.
 */
export const PBOM_GRID_COLS = [
  { key: 'SortKey', label: 'Sort', kind: 'num', width: 48 },
  { key: 'SpecDetailName', label: '관리그룹', kind: 'text', width: 72 },
  { key: 'SpecDetailNameK', label: '사양설명', kind: 'text', width: 112 },
  { key: 'PQty', label: '사양수량', kind: 'text', width: 48 },
  { key: 'BOMLevel', label: 'BOM레벨', kind: 'text', width: 48 },
  { key: 'Chknum', label: '항번', kind: 'text', width: 48 },
  { key: 'ParentPartNo', label: '모품번', kind: 'text', width: 128 },
  { key: 'ItemNo', label: '자재번호', kind: 'text', width: 128 },
  { key: 'Qty', label: '수량', kind: 'num', width: 80 },
  { key: 'POYn', label: '구매여부', kind: 'flag', width: 64 },
  { key: 'PDYn', label: '유상사급', kind: 'flag', width: 64 },
  { key: 'NeedQty1', label: '소요수량', kind: 'num', width: 80 },
  { key: 'MatYn', label: '원소재사용여부', kind: 'flag', width: 80 },
  { key: 'IsStop', label: '구매중단', kind: 'flag', width: 80 },
  { key: 'PlmYN', label: '생산BOM', kind: 'flag', width: 56 },
  { key: 'InOutCheckYN', label: '불출', kind: 'flag', width: 64 },
  { key: 'ItemName', label: '자재명', kind: 'text', width: 128 },
  { key: 'SupplyInfo', label: '수급속성', kind: 'text', width: 128 },
  { key: 'ConsignedMatYN', label: '무상사급', kind: 'flag', width: 80 },
  { key: 'Spec', label: '자재규격', kind: 'text', width: 128 },
  { key: 'AttrMfgSeqName', label: '제조속성', kind: 'text', width: 112 },
  { key: 'PORemark', label: '구매 비고', kind: 'text', width: 160 },
  { key: 'ApproReqQty', label: '품의진행수량', kind: 'num', width: 64 },
  { key: 'POQty', label: '발주진행수량', kind: 'num', width: 64 },
  { key: 'POReqQty', label: '요청진행수량', kind: 'num', width: 64 },
  { key: 'DelvQty', label: '납품진행수량', kind: 'num', width: 64 },
  { key: 'DelvInQty', label: '입고진행수량', kind: 'num', width: 64 },
  { key: 'PurPrice', label: '구매단가', kind: 'num', width: 112 },
  { key: 'PurCustName', label: '거래처', kind: 'text', width: 160 },
  { key: 'StkQty', label: '현재고', kind: 'num', width: 80 },
  { key: 'UserName', label: '구매담당자', kind: 'text', width: 160 },
  { key: 'LeadTime', label: 'LeadTime', kind: 'num', width: 160 },
  { key: 'Stuff', label: '재질', kind: 'text', width: 160 },
  { key: 'ProcName', label: '공정', kind: 'text', width: 80 },
  { key: 'ParentProcName', label: '부모공정', kind: 'text', width: 128 },
  { key: 'ProdItemNo', label: '완성품번', kind: 'text', width: 128 },
  { key: 'ProcItemNo', label: '공정품번', kind: 'text', width: 128 },
  { key: 'LocationNo', label: 'LocationNo', kind: 'text', width: 128 },
  { key: 'PItemNo', label: '사양품번', kind: 'text', width: 160 },
  { key: 'IsResQC', label: '검사대상', kind: 'flag', width: 160 },
  { key: 'UnitName', label: '단위', kind: 'text', width: 48 },
  { key: 'AssetName', label: '최종수정자', kind: 'text', width: 72 },
  { key: 'ItemRemark', label: '최종수정일', kind: 'text', width: 80 },
  { key: 'MAXITEMNO', label: '자재번호최신', kind: 'text', width: 120 },
  { key: 'PurAmt', label: '구매금액', kind: 'num', width: 128 },
  { key: 'CurrName', label: '통화', kind: 'text', width: 96 },
  { key: 'ControlNo', label: '그룹', kind: 'text', width: 96 },
  { key: 'AddPBOM', label: '생산BOM추가', kind: 'flag', width: 160 },
  { key: 'MRemark', label: '자재팀비고', kind: 'text', width: 160 },
  { key: 'OrderQty', label: '총 소요수량', kind: 'num', width: 160 },
  { key: 'WorkOrderNo', label: '작업지시번호', kind: 'text', width: 160 },
  { key: 'OutProcReqQty', label: '자재출고요청수량', kind: 'num', width: 160 },
  { key: 'OutProcQty', label: '자재출고수량', kind: 'num', width: 160 },
  { key: 'POReqNo', label: '요청번호', kind: 'text', width: 160 },
  { key: 'POReqDate', label: '요청일자', kind: 'text', width: 160 },
  { key: 'POReqName', label: '요청담당자', kind: 'text', width: 160 },
  { key: 'ApproReqNo', label: '품의번호', kind: 'text', width: 160 },
  { key: 'ApproReqDate', label: '품의일자', kind: 'text', width: 160 },
  { key: 'ApproReqName', label: '품의담당자', kind: 'text', width: 160 },
  { key: 'PONo', label: '발주번호', kind: 'text', width: 160 },
  { key: 'PODate', label: '발주일자', kind: 'text', width: 160 },
  { key: 'POName', label: '발주담당자', kind: 'text', width: 160 },
  { key: 'DelvNo', label: '납품번호', kind: 'text', width: 160 },
  { key: 'DelvDate', label: '납품일자', kind: 'text', width: 160 },
  { key: 'DelvName', label: '납품담당자', kind: 'text', width: 160 },
  { key: 'DelvInNo', label: '입고번호', kind: 'text', width: 160 },
  { key: 'DelvInDate', label: '입고일자', kind: 'text', width: 160 },
  { key: 'DelvInName', label: '입고담당자', kind: 'text', width: 160 },
  { key: 'ItemInRemark', label: '자재등록비고', kind: 'text', width: 480 },
  { key: 'WHSeq', label: '창고코드', kind: 'num', width: 160 },
  { key: 'WHName', label: '창고명', kind: 'text', width: 160 },
  { key: 'IsStopRemark', label: '구매중단사유', kind: 'text', width: 480 },
  { key: 'RequestDate', label: '구매계획일자', kind: 'ymd', width: 160 },
  { key: 'RequestYN', label: '구매계획확인', kind: 'flag', width: 160 },
  { key: 'ProcTypeName', label: 'POP 공정흐름명', kind: 'text', width: 160 },
  { key: 'RequestDateCnt', label: 'LeadTime-구매계획일', kind: 'text', width: 160 },
  { key: 'MatProcName', label: '자재관리공정', kind: 'text', width: 160 },
  { key: 'IsStopUserSeq', label: '구매중단자코드', kind: 'text', width: 160 },
  { key: 'IsStopUserName', label: '구매중단자', kind: 'text', width: 160 },
  { key: 'MRPYN', label: 'MRP진행여부', kind: 'flag', width: 80 },
  { key: 'RevQty', label: '리비전재고', kind: 'num', width: 160 },
  { key: 'InvoiceNo', label: '거래명세서번호', kind: 'text', width: 160 },
  { key: 'InvoiceQty', label: '거래명세서수량', kind: 'num', width: 160 },
  { key: 'MatProcSeq', label: '불출공정코드', kind: 'text', width: 192 },
  { key: 'POCoatName', label: '구매 시 도장여부', kind: 'text', width: 160 },
  { key: 'DelvInCoatName', label: '입고 후 도장여부', kind: 'text', width: 160 },
  { key: 'ColorCodeYN', label: '색상코드 여부', kind: 'flag', width: 160 },
  { key: 'POCoat', label: '구매 시 도장여부코드', kind: 'num', width: 128 },
  { key: 'DelvInCoat', label: '입고 후 도장여부코드', kind: 'num', width: 128 },
  { key: 'ColorCdValue', label: '색상코드', kind: 'text', width: 160 },
  { key: 'Color', label: '색상', kind: 'text', width: 128 },
  { key: 'AdjustDays', label: '구매계획조정일', kind: 'text', width: 80 },
  { key: 'CoatNo', label: '도장세트번호', kind: 'text', width: 80 },
  { key: 'IOChkUserName', label: '불출자', kind: 'text', width: 96 },
  { key: 'IOChkDate', label: '불출일', kind: 'iochkdate', width: 128 },
  { key: 'ColorSeq', label: '색상Seq', kind: 'text', width: 160 },
  { key: 'ColorNo', label: '색상번호', kind: 'text', width: 80 },
];

/**
 * 기본 표시 컬럼 10개 (Task 10 §A, 사용자 지정 순서 그대로).
 * 그리드 초기 표시 = 이 10개만, 나머지 87개는 우측 컬럼리스트 "추가 가능" 섹션에서 체크로 추가.
 */
export const DEFAULT_GRID_KEYS = [
  'SortKey', 'SpecDetailName', 'SpecDetailNameK', 'PQty', 'BOMLevel',
  'Chknum', 'ParentPartNo', 'ItemNo', 'Qty', 'POYn',
];

/** SP 반환 nchar 플래그('1 '/'0 ') → boolean */
export function normalizeFlag(v) {
  return String(v ?? '').trim() === '1';
}

/** 'yyyymmdd' → 'yyyy-mm-dd' (그 외 형식은 null) */
export function normalizeYmd(v) {
  const s = String(v ?? '').trim();
  if (!/^\d{8}$/.test(s)) return null;
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
}

/**
 * IOChkDate 전용 — SQL datetime(Date 인스턴스 또는 JSON 직렬화된 ISO 8601 문자열) → 'yyyy-mm-dd'.
 * RequestDate 등 8자리 문자열 컬럼과 근본적으로 다른 실제 컬럼 타입(datetime)이라 normalizeYmd와 분리.
 */
export function normalizeIsoDate(v) {
  if (v === null || v === undefined || v === '') return null;
  const s = v instanceof Date ? v.toISOString() : String(v);
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(s);
  return m ? m[1] : null;
}

/**
 * SP 결과 셀 값 방어적 정규화 — 배열이면 스칼라로 축약.
 * 2026-07-06 EAP36/2026_002 실DB 관측: evdm_SPDPBOMALLQuery의 `SupplyInfo`가 SP 내부 중복 SELECT로
 * mssql 드라이버(동일 컬럼명 충돌 시 배열 병합)에서 배열로 반환됨. 화면 표시 대상에 포함되며 처음 발현.
 */
export function normalizeCell(v) {
  if (Array.isArray(v)) {
    const hit = v.find((x) => x !== null && x !== undefined && String(x).trim() !== '');
    return hit ?? null;
  }
  return v;
}

const FLAG_COLS = PBOM_GRID_COLS.filter((c) => c.kind === 'flag').map((c) => c.key);
const YMD_COLS = PBOM_GRID_COLS.filter((c) => c.kind === 'ymd').map((c) => c.key);
const IOCHKDATE_COLS = PBOM_GRID_COLS.filter((c) => c.kind === 'iochkdate').map((c) => c.key);
const PASS_COLS = PBOM_GRID_COLS.filter((c) => c.kind === 'text' || c.kind === 'num').map((c) => c.key);

export function pickPbomColumns(row) {
  // 모든 계열이 normalizeCell을 먼저 통과 — SP 중복 별칭 배열 방어를 대칭 적용 (어떤 컬럼이든 발현 가능)
  const out = {};
  for (const c of PASS_COLS) out[c] = normalizeCell(row[c]) ?? null;
  for (const c of FLAG_COLS) out[c] = normalizeFlag(normalizeCell(row[c]));
  for (const c of YMD_COLS) out[c] = normalizeYmd(normalizeCell(row[c]));
  for (const c of IOCHKDATE_COLS) out[c] = normalizeIsoDate(normalizeCell(row[c]));
  return out;
}

/**
 * 원본 화면 조회 후 Lua(PBOMQuery exec7/9, 2026-07-06 .206 실측)의 행 배경색 규칙 재현.
 * 적용 순서가 의미를 가진다 — 나중 규칙이 앞 규칙을 덮어쓴다 (Lua 실행 순서 그대로).
 * null 반환 = 색 없음(기본 배경).
 */
export function pbomRowColor(row) {
  const n = (v) => Number(v ?? 0);
  let color = null;
  if (row.POYn === false) color = '#FDE9D9';           // 비구매
  if (row.POYn === true) {
    color = '#66FF99';                                  // 구매대상 (품의완료·입고대기)
    const fqty = n(row.OrderQty) - n(row.ApproReqQty);  // 품의 잔량
    const inQty = n(row.OrderQty) - n(row.DelvInQty);   // 입고 잔량
    if (fqty > 0) color = '#FFFF99';                    // 품의 미완
    if (inQty <= 0) color = '#FFFFFF';                  // 입고 완료 (별도 if — fqty 규칙을 덮음)
  }
  if (row.IsStop === true) color = '#FFFFFF';           // 구매중단
  if (row.InOutCheckYN === true) color = '#F5F5F5';     // 불출 (exec9. 2026-07-06 정정: 기존 '출하완료분' 오표기)
  if (row.RequestYN === true) color = '#F61D52';        // 계획일자 요청 강조 (exec9 최종)
  return color;
}
