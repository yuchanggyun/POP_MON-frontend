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

/** 화면 표시에 필요한 37컬럼 (113컬럼 원본에서 선별 — 응답 크기 절감) */
const FLAG_COLS = ['POYn', 'PDYn', 'MatYn', 'ConsignedMatYN', 'IsStop'];
const YMD_COLS = ['RequestDate'];
const PASS_COLS = [
  'SortKey', 'SpecDetailName', 'SpecDetailNameK', 'PQty', 'BOMLevel', 'BomOrderSerl',
  'PItemNo', 'ParentPartNo', 'ItemNo', 'ItemName', 'Spec', 'UnitName',
  'Qty', 'NeedQty1', 'OrderQty', 'SupplyInfo', 'StkQty', 'RevQty', 'WHName',
  'POReqQty', 'ApproReqQty', 'POQty', 'DelvQty', 'DelvInQty',
  'IOChkUserName', 'IOChkDate', 'ProcName', 'ControlNo',
  'OrderInfoSeq', 'BomOrderSeq', 'ItemSeq',
];

export function pickPbomColumns(row) {
  const out = {};
  for (const c of PASS_COLS) out[c] = row[c] ?? null;
  for (const c of FLAG_COLS) out[c] = normalizeFlag(row[c]);
  for (const c of YMD_COLS) out[c] = normalizeYmd(row[c]);
  return out;
}
