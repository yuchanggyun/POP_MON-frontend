// 화면8 BOMHub-담당자별구매진행상황조회_EVDM (2003638) — 순수 상수·순수함수 (클라/서버 공용)
//
// ★ DB·네트워크 코드 금지 — 클라이언트 번들에 mssql 이 딸려 들어간다.
// 그리드 정의는 운영 `_TCAPgmSheets`(PgmSeq=2003638) 원문에서 가져왔다 — 추측 매핑 없음.
// 근거: docs/bomhub-basic-web/probes/screen_2003638.md · 설계: docs/bomhub-basic-web/DESIGN-2003638.md

export const PGM_SEQ = 2003638;
export const SHEET_CONTROL_SEQ = 1261; // 단일 시트

// ─── 봉투 필드 (운영 OPENXML WITH 원문 그대로 · DataBlock2 14필드) ──────────────
//
// ⚠ `SrartDate` 는 **원본 오타가 그대로 계약**이다(StartDate 아님). 고치면 기간 조건이 통째로 무시된다.
//    2003774 와 같은 함정이다.
export const QUERY_FIELDS = Object.freeze([
  'BizUnit', 'SpecSeq', 'ModelSeq',
  'SerialNoFrom', 'SerialNoTo',
  'SrartDate', 'EndDate',
  'InOutCheckYN', 'UserName', 'POYn',
  'IsStop', 'POStatus', 'POchk', 'RealPOName',
]);

// ─── 🔴 빈값 함정 — 플래그마다 규칙이 다르다 (실측 2026-07-31) ─────────────────
//
// 정상 조회 885행과 같은 조건에서 플래그 하나만 비웠을 때:
//   InOutCheckYN=''  →   0행 (123ms)   `@X='0' OR (@X='1' AND …)` 양쪽 다 거짓
//   POchk=''         →   0행 (121ms)   `(@POchk='0' AND …) OR (@POchk='1' AND …)` 양쪽 다 거짓
//   POStatus=0       →   0행  (49ms)   6개 코드 등호 비교만 있어 0 은 어느 분기도 아님
//   POYn=''          → 885행           `@X='0' OR <조건>` 이라 무해 ('1' 과 동일 동작)
//
// **예외도 경고도 없이 조용히 빈다.** 그래서 웹은 4개 플래그를 항상 명시 전송한다.
// ⚠ SP 의 `ISNULL(POChk,'0')` 는 NULL 만 막는다 — 빈 문자열은 못 막는다.
export const QUERY_DEFAULTS = Object.freeze({
  InOutCheckYN: '1', // 출하완료제외  (원본 DefaultValue='1')
  POYn: '1',         // 구매대상      (원본 DefaultValue='1')
  IsStop: '1',       // 구매중단제외  (원본 DefaultValue='1')
  POchk: '0',        // 누적조회 미체크 — 원본 저장값은 '' 지만 클라이언트가 '0' 으로 직렬화한다
  POStatus: 2000279001, // 선택안함
});

/** 구매진행상황 — SP 원문 주석에서 확정(메타 `_TCAMinor` 에는 없다) */
export const PO_STATUS = Object.freeze([
  { value: 2000279001, label: '선택안함' },
  { value: 2000279002, label: '구매요청 미진행' },
  { value: 2000279003, label: '구매품의 미진행' },
  { value: 2000279004, label: '구매발주 미진행' },
  { value: 2000279005, label: '구매납품 미진행' },
  { value: 2000279006, label: '구매입고 미진행' },
]);

/**
 * ★ 「누적조회」의 정확한 의미 — UI 에 반드시 노출한다.
 *
 * 일반(`POchk='0'`)은 **앞 단계가 끝난 것만** 본다(배타).
 * 누적(`POchk='1'`)은 앞 단계 완료 조건을 **떼고** 본다(포함).
 *
 * 실측(같은 조건, 구매입고 미진행): 일반 **0행** / 누적 **827행**.
 * 체크박스 하나가 "없음"과 "827건"을 가른다 — 사용자가 0건을 보고 "다 입고됐다"고
 * 오해하면 업무 판단이 틀어진다. 그래서 0행일 때 안내를 띄운다.
 */
export const POCHK_HINT = '앞 단계 완료 여부를 무시하고 «아직 끝나지 않은 전부»를 본다';
export const EMPTY_HINT_WHEN_EXCLUSIVE =
  '결과가 없습니다. 「누적조회」를 켜면 앞 단계가 안 끝난 건까지 나올 수 있습니다.';

// ─── 성능·상한 (실측 기반 — 추정 아님) ────────────────────────────────────────
//
// 원본 기본값 상태 실측(운영, 2026-07-31):
//   BizUnit=5 + SpecSeq     885행 /   297ms
//   BizUnit=2 + SpecSeq   1,200행 /   789ms
//   BizUnit=5 (사양 미지정) 2,739행 / 1,044ms
//   🔴 BizUnit=2 (사양 미지정) 108,411행 / 20,964ms  ← SpecSeq 를 필수로 두는 근거
export const QUERY_TIMEOUT_MS = Number(process.env.BOMHUB_EMPBUY_TIMEOUT_MS) || 30000;
export const ROW_CAP = 20000;      // 프로젝트 통일값
export const ROW_CAP_MAX = 50000;

// ─── 그리드 (운영 `_TCAPgmSheets` 원문 Col,ColSeq 순 · 36열 = 표시 26 / HID 10) ──
//
// ⚠ **`Col=35` 가 2건**이다(`ProcTypeName` ColSeq=34 / `RequestYN` ColSeq=35).
//    `Col` 만으로 키를 만들면 깨진다 — 원문 순서는 `Col, ColSeq` 두 키로 정해진다.
// ⚠ SP 는 **42열**을 준다(그리드보다 6열 많음: SpecName·ItemSeq·ConsignedMatYN·PDYn·
//    UserName·POCustSeq). **원본 표시 상태를 따라 그리드 36열만 화면에 낸다.**
export const COLUMNS = Object.freeze([
  { field: 'OrderInfoSeq', title: 'OrderInfoSeq', hidden: true },
  { field: 'BizUnit', title: 'BizUnit', hidden: true },
  { field: 'ProdPlanSeq', title: '생산계획코드', hidden: true },
  { field: 'ProdPlanNo', title: '생산계획번호' },
  { field: 'SpecSeq', title: 'SpecSeq', hidden: true },
  { field: 'SpecSerl', title: 'SpecSerl', hidden: true },
  { field: 'ModelSeq', title: 'ModelSeq', hidden: true },
  { field: 'ModelName', title: '기종' },
  { field: 'SerialNo', title: '제작호기' },
  { field: 'SpecDetailName', title: '관리그룹' },
  { field: 'SpecDetailNameK', title: '사양설명' },
  { field: 'BomOrderSeq', title: 'BomOrderSeq', hidden: true },
  { field: 'BomOrderSerl', title: 'BomOrderSerl', hidden: true },
  { field: 'PItemNo', title: '사양품번' },
  { field: 'ItemNo', title: '자재번호' },
  { field: 'ItemName', title: '자재명' },
  { field: 'POYN', title: '구매여부', type: 'flag' },     // ⚠ SP 출력은 `POYN`(대문자 N), 봉투 입력은 `POYn`
  { field: 'IsStop', title: '구매중단', type: 'flag' },
  { field: 'Qty', title: '수량', type: 'num' },
  { field: 'NeedQty1', title: '소요수량', type: 'num' },
  { field: 'OrderQty', title: '총소요수량', type: 'num' },
  { field: 'CustSeq', title: 'CustSeq', hidden: true },
  { field: 'CustName', title: '거래처' },
  { field: 'POName', title: '구매담당자' },
  { field: 'RealPOName', title: '발주자' },
  { field: 'POCustName', title: '발주처' },
  { field: 'LeadTime', title: 'LeadTime' },
  { field: 'POReqQty', title: '요청진행수량', type: 'num' },
  { field: 'ApproReqQty', title: '품의진행수량', type: 'num' },
  { field: 'POQty', title: '발주진행수량', type: 'num' },
  { field: 'DelvQty', title: '납품진행수량', type: 'num' },
  { field: 'DelvInQty', title: '입고진행수량', type: 'num' },
  { field: 'RequestDate', title: '구매계획일자', type: 'date' },
  { field: 'ProcTypeName', title: 'POP공정흐름명' },
  { field: 'RequestYN', title: 'RequestYN', hidden: true },
  { field: 'IsStopRemark', title: '구매중단사유' },
]);

export const VISIBLE_COLUMNS = Object.freeze(COLUMNS.filter((c) => !c.hidden));

/**
 * ★ 체크 컬럼 정규화 — 운영 분포가 지저분하다.
 * `IsStop`: `'0 '` 1,359,023 / **`''` 863,036** / `'1 '` 581,279 / `NULL` 140,758 (2026-07-29 실측)
 * ⇒ `nchar` 패딩·빈문자·NULL 을 전부 **미체크**로 정규화한다. `'1'` 만 체크다.
 */
export function isFlagOn(v) {
  return String(v ?? '').trim() === '1';
}

/**
 * 원본 Query Lua 의 행 강조 규칙 — `RequestYN='1'` 행의 배경색을 바꾼다(`-647854`).
 * INIT Lua 가 화면에 띄우는 설명:
 *   ▶색상표시조건 : (현재일자-구매계획일자 차이 일수) < 리드타임 + 구매대상 + 구매중단x + 구매입고미완료
 */
export function isUrgent(row) {
  return isFlagOn(row?.RequestYN);
}

// ─── 표시 헬퍼 (형제 화면과 동일 규약) ────────────────────────────────────────

/** `showKeys` 가 켜지면 내부키(HID)까지 보여 준다 — 원본 표시 상태는 숨김이 기본이다. */
export function visibleColumns(cols = COLUMNS, showKeys = false) {
  return showKeys ? cols : cols.filter((c) => !c.hidden);
}

export function fmtNum(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '';
  return n.toLocaleString('ko-KR', { maximumFractionDigits: 3 });
}

/** `yyyymmdd` 또는 datetime → `yyyy-mm-dd`. 값이 없으면 빈칸(‘-’ 같은 임의 표기 금지). */
export function fmtYmd(v) {
  const s = String(v ?? '').trim();
  if (!s) return '';
  if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 셀 값 표시 — 컬럼 type 에 따라 분기 */
export function fmtCell(row, col) {
  const v = row?.[col.field];
  if (col.type === 'flag') return isFlagOn(v) ? '✓' : '';
  if (col.type === 'num') return fmtNum(v);
  if (col.type === 'date') return fmtYmd(v);
  return String(v ?? '').trim();
}
