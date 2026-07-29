// 화면2 BOMHub-파트북관리_EVDM (2003520) — 순수 상수·순수함수 (클라/서버 공용)
//
// ★ DB·네트워크 코드 금지 — 클라이언트 번들에 mssql 이 딸려 들어간다.
// 그리드 정의는 운영 `_TCAPgmSheets`(PgmSeq=2003520) 원문에서 가져왔다 — 추측 매핑 없음.
// 근거: docs/bomhub-basic-web/probes/screen_2003520.md

export const PGM_SEQ = 2003520;

/** 원본 그리드 시트 (ControlSeq) — 4단 계층 */
export const SHEETS = Object.freeze({
  spec: 161,      // SS1 사양구조   (m1)
  orderInfo: 168, // SS2 수주정보   (m2a)
  partBook: 1048, // SS3 파트북     (m3a)
  partBookSub: 1051, // SS4 파트북 Sub (m4)
});

// ─── 봉투 필드 (OPENXML WITH 원문 그대로) ─────────────────────────────────────
//
// ★★ 블록명은 `lib/ksXml.mjs` 의 SP_WHITELIST 가 갖는다. **그리드의 DataBlock 과 다르다** —
//    원본 Lua 가 ChangeDataBlockName() 으로 바꿔 보내기 때문이다. 시트 정의를 보고 고치지 마라.

export const SPEC_FIELDS = Object.freeze(['BizUnit', 'SpecSeq']);
export const ORDERINFO_FIELDS = Object.freeze(['BizUnit', 'SpecSeq', 'InOutCheckYN', 'DVStatus']);

/** m3a `Evdm_SPDSpecBomPartBookQuery` — 필수 BizUnit·OrderInfoSeq */
export const PARTBOOK_FIELDS = Object.freeze(['BizUnit', 'ModelSeq', 'SerialNo', 'OrderInfoSeq']);

/** m3b `EVDM_TPDSpecBomPartBook_FileQuery` — 필수 3키 전부 */
export const FILE_FIELDS = Object.freeze(['BizUnit', 'OrderInfoSeq', 'SpecSeq']);

/** m4 `Evdm_SPDSpecBomPartBookSubQuery` — 필수 3키 전부
 *  ⚠ `ItemNo` 는 SP 안에서 **`PARENT_PART_NO`(상위품번)** 에 매칭된다. 하위품번이 아니다. */
export const SUB_FIELDS = Object.freeze(['BizUnit', 'ItemNo', 'FigNo']);

/** 화면2 는 컨트롤 DefaultValue 가 없다 → 수주정보는 전체('0') 기본. */
export const ORDERINFO_DEFAULTS = Object.freeze({ InOutCheckYN: '0', DVStatus: 0 });

// ─── 그리드 컬럼 (운영 `_TCAPgmSheets` 원문 Col 순서) ─────────────────────────

/** SS3 파트북 — ControlSeq 1048 / 14열 (표시 6 · HID 8) */
export const PARTBOOK_COLUMNS = Object.freeze([
  { field: 'OrderInfoSeq', title: '수주내부코드', hidden: true },
  { field: 'BizUnit', title: '사업부문코드', hidden: true },
  { field: 'BizUnitName', title: '사업부문', hidden: true },
  { field: 'ModelSeq', title: '기종코드', hidden: true },
  { field: 'ModelName', title: '기종', hidden: true },
  { field: 'SerialNo', title: '제작호기', hidden: true },
  { field: 'SpecSeq', title: '사양구조', hidden: true },
  { field: 'SpecSerl', title: '사양순번', hidden: true },
  { field: 'FigNo', title: '피그넘버' },
  { field: 'ItemNo', title: '품번' },
  { field: 'ItemName', title: '품명' },
  { field: 'ItemEngName', title: '영문품명' },
  { field: 'Memo', title: '품번메모' },
  { field: 'IsOk', title: '완료', type: 'flag' },
]);

/** SS4 파트북 Sub — ControlSeq 1051 / 10열 (표시 7 · HID 3) */
export const PARTBOOK_SUB_COLUMNS = Object.freeze([
  { field: 'BizUnit', title: '사업부문코드', hidden: true },
  { field: 'FigNo', title: 'FigNo', hidden: true },
  { field: 'PARENT_PART_NO', title: '상위품번', hidden: true },
  { field: 'CHK_NUM', title: '항번' },
  { field: 'CHILD_PART_NO', title: '품번' },
  { field: 'ItemName', title: '품명' },
  { field: 'ItemEngName', title: '영문품명' },
  { field: 'Spec', title: '규격' },
  { field: 'Qty', title: '수량', type: 'num' },
  { field: 'Remark', title: '비고' },
]);

/** SS2 수주정보 표시용 (화면6 과 동일 SP·동일 시트 정의) */
export const ORDERINFO_COLUMNS = Object.freeze([
  { field: 'ModelName', title: '제품명' },
  { field: 'SerialNo', title: '제작호기' },
  { field: 'SpecDate', title: '수주일자', type: 'ymd' },
  { field: 'SalesArea', title: '판매지역' },
  { field: 'TargetDvDate', title: '출하목표일', type: 'ymd' },
  { field: 'DvDate', title: '출하일', type: 'ymd' },
  { field: 'Qty', title: '출하대수', type: 'num' },
]);

export const ROW_CAP = 5000;
export const ROW_CAP_MAX = 20000;
export const QUERY_TIMEOUT_MS = 60_000;

export function fmtYmd(v) {
  const s = String(v ?? '').trim();
  return /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : s;
}

export function fmtNum(v) {
  if (v === null || v === undefined || v === '') return '';
  const n = Number(v);
  return Number.isFinite(n) ? n.toLocaleString() : String(v);
}

export function trimFlag(v) {
  return String(v ?? '').trim();
}

export function visibleColumns(cols, showKeys) {
  return cols.filter((c) => showKeys || !c.hidden);
}
