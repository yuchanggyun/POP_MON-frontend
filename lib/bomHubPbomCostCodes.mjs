// 화면6 BOMHub조회-자재생산BOM 원가조회_EVDM (2003496) — 순수 상수·순수함수 (클라/서버 공용)
//
// ★ 이 파일에는 DB·네트워크 코드를 절대 넣지 마라. 클라이언트 번들에 mssql 이 딸려 들어간다.
//
// 실측 근거: docs/bomhub-basic-web/probes/screen_2003496.md
//   그리드 정의는 운영 `_TCAPgmSheets`(PgmSeq=2003496) 원문에서 가져왔다 — 추측 매핑 없음.
//
// 🔴 이 화면은 원본이 **쓰기 화면**이다. 웹은 조회 3메서드(m1·m2a·m3)만 재현한다.
//   저장·삭제(m5·m7·m8·m9·m12·m15)는 SP 자체를 화이트리스트에 넣지 않아 호출 경로가 없다.

export const PGM_SEQ = 2003496;

/** 원본 그리드 시트 → 웹 화면 매핑 (ControlSeq 기준, `_TCAPgmSheets` 실측) */
export const SHEETS = Object.freeze({
  spec: 161,       // DataBlock1 — 사양구조 마스터 (m1)
  orderInfo: 168,  // DataBlock2 — 수주정보     (m2a)
  cost: 1019,      // DataBlock5 — 원가 본체    (m3)  ← 이 화면의 본체
});

// ─── 봉투 필드 화이트리스트 (OPENXML WITH 원문 그대로. 케이싱 정규화 금지) ──────

/** m1 `Evdm_SPDSpecMQuery_WEB` /ROOT/DataBlock1 */
export const SPEC_FIELDS = Object.freeze(['BizUnit', 'SpecSeq']);

/** m2a `EVDM_SPDSpecOrderInfoQuery_WEB` /ROOT/DataBlock2 */
export const ORDERINFO_FIELDS = Object.freeze(['BizUnit', 'SpecSeq', 'InOutCheckYN', 'DVStatus']);

/** m3 `evdm_SPDPBOMALLGroupPBOMQuery` /ROOT/DataBlock2
 *  ⚠ 필수 등치조건은 BizUnit·SpecSeq·**OrderInfoSeq**. ModelSeq/SerialNo 는 WHERE 에 없다
 *    (읽기는 하지만 조건으로 쓰이지 않는다). 계약 유지를 위해 자리는 채운다. */
export const COST_FIELDS = Object.freeze(['BizUnit', 'SpecSeq', 'ModelSeq', 'SerialNo', 'OrderInfoSeq']);

/** 이 화면의 컨트롤에는 DefaultValue 가 설정된 것이 **0건**이다(probe §2 전수).
 *  수주정보 SP 는 W7 과 같은 봉투라 같은 기본값 규약을 쓴다 — 원본 화면6 은 이 조건 위젯이 없으므로
 *  "전체"(`'0'`)를 기본으로 둔다. W7(출하완료제외 기본 ON)과 다르다는 점에 주의. */
export const ORDERINFO_DEFAULTS = Object.freeze({ InOutCheckYN: '0', DVStatus: 0 });

// ─── 그리드 컬럼 (운영 `_TCAPgmSheets` 원문 순서 = Col 오름차순) ────────────────

/** 수주정보 그리드 — ControlSeq 168 / 15열 (표시 9 · HID 6) */
export const ORDERINFO_COLUMNS = Object.freeze([
  { field: 'ModelName', title: '제품명' },
  { field: 'SerialNo', title: '제작호기' },
  { field: 'SpecDate', title: '수주일자', type: 'ymd' },
  { field: 'SalesArea', title: '판매지역' },
  { field: 'TargetDvDate', title: '출하목표일', type: 'ymd' },
  { field: 'DvDate', title: '출하일', type: 'ymd' },
  { field: 'Qty', title: '출하대수', type: 'num' },
  { field: 'Certi1Name', title: '인증1' },
  { field: 'Certi2Name', title: '인증2' },
  { field: 'Certi1', title: '인증1내부코드', hidden: true },
  { field: 'Certi2', title: '인증2내부코드', hidden: true },
  { field: 'FileSeq', title: '파일내부순번', hidden: true },
  { field: 'OrderInfoSeq', title: '수주내부관리순번', hidden: true },
  { field: 'SpecSeq', title: '사양구조내부코드', hidden: true },
  { field: 'ModelSeq', title: '제품내부코드', hidden: true },
]);

/** 원가 본체 — ControlSeq 1019 / 16열. SP 출력 16컬럼과 1:1 대응(실측 확인). */
export const COST_COLUMNS = Object.freeze([
  { field: 'ItemSeq', title: '자재내부코드', hidden: true },
  { field: 'ItemNo', title: '자재번호' },
  { field: 'ItemName', title: '자재명' },
  { field: 'Spec', title: '자재규격' },
  { field: 'Qty', title: '수량', type: 'num' },
  { field: 'NeedQty1', title: '소요수량', type: 'num' },
  { field: 'StkQty', title: '현재고', type: 'num' },
  { field: 'Stuff', title: '재질' },
  { field: 'POYn', title: '구매여부', type: 'flag', hidden: true },
  { field: 'PurAmt', title: '구매금액', type: 'num' },
  { field: 'CurrName', title: '통화' },
  { field: 'LastPurPrice', title: '최근 입고가', type: 'num' },
  { field: 'PurCustName', title: '거래처' },
  { field: 'PreRevLastPurPrice', title: '이전 리비전 입고가', type: 'num' },
  { field: 'PurAvgPrice', title: '자재평균 입고가', type: 'num' },
  { field: 'InOutPrice', title: '생산투입원가', type: 'num' },
]);

/** 원본 SP 는 최종 SELECT 에 ORDER BY 가 있고 2회 실행 행 순서가 동일함을 실측했다(결정적).
 *  따라서 **웹이 재정렬하지 않는다** — 원본 순서를 그대로 보존한다.
 *  (2003774·2003637 처럼 ORDER BY 가 없거나 동률이 많은 화면과 다르다. 그쪽은 tie-breaker 를 부과했다.) */
export const SORT_APPLIED_BY_APP = false;

/** 전송량 상한. DB 부하는 이걸로 줄지 않는다 — 그건 timeout 이 담당한다. */
export const ROW_CAP = 5000;
export const ROW_CAP_MAX = 20000;

/** m3 는 실측 8.3초다(1,972행). 넉넉히 잡되 무한정 물고 있지 않게 한다. */
export const QUERY_TIMEOUT_MS = 90_000;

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

/** 표시용 컬럼만 (내부키 토글용) */
export function visibleColumns(cols, showKeys) {
  return cols.filter((c) => showKeys || !c.hidden);
}

/** 🔴 재고 부족 판정 — **`StkQty === null` 은 "재고 정보 없음"이지 "재고 0" 이 아니다.**
 *
 *  초판은 `Number(StkQty) < Number(NeedQty1)` 로만 판정해 null 을 0 으로 취급했다.
 *  실측(BizUnit=2/SpecSeq=2002041/OI=23, 1,972행): **StkQty null 이 630행**이라
 *  부족이 923건으로 나왔으나 **실제는 293건** — 3.1배 부풀린 거짓 신호였다.
 *  이 지표는 원본 화면에 없는 웹의 보조 표시이므로, 틀리면 원본보다 나쁘다.
 *
 *  @returns {'short'|'ok'|'unknown'}
 */
export function stockState(row) {
  const s = row?.StkQty;
  if (s === null || s === undefined || String(s).trim() === '') return 'unknown';
  const stk = Number(s);
  const need = Number(row?.NeedQty1);
  if (!Number.isFinite(stk) || !Number.isFinite(need)) return 'unknown';
  return stk < need ? 'short' : 'ok';
}
