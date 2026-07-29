// BOMHub PBOM출고요청 2화면 — 순수 상수·순수함수 (클라/서버 공용)
//   2003664 FrmPDGroupStructurePBOMMatOut_evdm     → variant 'std'
//   2003699 FrmPDGroupStructurePBOMMatOut_CP_evdm  → variant 'cp'
//
// ★ 이 파일에는 DB·네트워크 코드를 절대 넣지 마라.
//   클라이언트 번들에 mssql 이 딸려 들어간다(프로젝트 규약).
//
// 실측 근거: vault `15_W7-probe-PBOM출고요청2화면.md`
//   (.206 / evdm_ro / SELECT + sys 카탈로그만 / 업무 SP EXEC 0건)

/** variant → SP명 맵. 두 화면의 유일한 실질 차이다.
 *  `_TCAPgmMethodItem` 64행 중 3행만 다르며 전부 MethodSeq 값 차이(2003169.1 ↔ .5). */
export const VARIANTS = Object.freeze({
  std: Object.freeze({
    key: 'std',
    label: 'BOMHub조회-PBOM출고요청',
    pgmSeq: 2003664,
    pbomSp: 'evdm_SPDGroupStructurePBOMMatOut_Query',
  }),
  cp: Object.freeze({
    key: 'cp',
    label: '(CP)PBOM출고요청',
    pgmSeq: 2003699,
    pbomSp: 'evdm_SPDGroupStructurePBOMMatOut_CP_Query',
  }),
});

export const VARIANT_KEYS = Object.freeze(['std', 'cp']);

export function resolveVariant(v) {
  const key = String(v ?? '').toLowerCase();
  if (!VARIANT_KEYS.includes(key)) {
    const e = new Error(`알 수 없는 variant: ${v} (허용: ${VARIANT_KEYS.join(', ')})`);
    e.code = 'BAD_PARAM';
    throw e;
  }
  return VARIANTS[key];
}

// ─── 봉투 필드 화이트리스트 ────────────────────────────────────────────────────
// OPENXML WITH 절 원문 그대로. 케이싱을 정규화하지 마라(STDUnitSeq/StdUnitQty 선례).

/** SS1 사양구조 — `Evdm_SPDSpecMQuery_WEB` /ROOT/DataBlock1
 *  ⚠ SP 본문에서 `--AND (@SpecSeq = 0 OR ...)` 가 주석 처리되어 SpecSeq 는 무시된다. */
export const SPEC_FIELDS = Object.freeze(['BizUnit', 'SpecSeq']);

/** SS2 수주정보 — `EVDM_SPDSpecOrderInfoQuery_WEB` /ROOT/DataBlock2 */
export const ORDERINFO_FIELDS = Object.freeze(['BizUnit', 'SpecSeq', 'InOutCheckYN', 'DVStatus']);

/** 메인 PBOM — `evdm_SPDGroupStructurePBOMMatOut_Query(_CP)` /ROOT/DataBlock2
 *  ⚠ CP판은 ProdPlanNo 를 받지만 SP 내부에서 @OrderInfoSeq 로 재조회해 덮어쓰므로 입력값이 무의미하다.
 *     따라서 화이트리스트에서 제외한다. */
export const PBOM_FIELDS = Object.freeze([
  'BizUnit', 'SpecSeq', 'ModelSeq', 'SerialNo', 'OrderInfoSeq', 'WorkOrderSeq',
]);

/** 출고이력 — `...MatOutTracking_Query` /ROOT/DataBlock3 */
export const TRACKING_FIELDS = Object.freeze(['BomOrderSeq', 'BomOrderSerl']);

// ─── 🔴 기본값 — 원본 화면의 DefaultValue 를 그대로 재현한다 ────────────────────
// 2003664/2003699 의 DefaultValue 보유 컨트롤은 **단 1개**다:
//   ControlSeq 291 `txtInOutCheckYN`(체크박스, 캡션 '출하완료제외') DefaultValue = '1'
//
// SP 본문 확증 — `EVDM_SPDSpecOrderInfoQuery` 최종 SELECT:
//   WHERE (@InOutCheckYN = '0' OR (@InOutCheckYN = '1' AND InOutCheckYN = '0'))
//   ※ 여기서 InOutCheckYN = CASE WHEN ISNULL(A.DvDate,'') <> '' THEN '1' ELSE '0' END  (출하일 존재 여부)
//   즉 기본값 1 = **출하 미완료 수주만**.
//
// ⚠ 이 기본값을 빠뜨리면 SS2 결과가 전량으로 부풀어 오른다 — 2003774 와 동일한 함정이다.
export const ORDERINFO_DEFAULTS = Object.freeze({ InOutCheckYN: '1', DVStatus: 0 });

// ─── 그리드 컬럼 정의 ─────────────────────────────────────────────────────────
// `_TCAPgmSheets` 실측. std=37열 / cp=41열이며, **차이는 SSNew2 의 CP 전용 4열뿐**이고
// 나머지 37열은 순서·폭·CellType 까지 완전히 같다.

const HID = { hidden: true };

/** SSNew2 자재생산 PBOM — 공통 37열 + CP 전용 4열 */
export const PBOM_COLUMNS = Object.freeze([
  // 내부키 (기본 숨김)
  { field: 'OrderInfoSeq', title: '수주내부코드', ...HID },
  { field: 'BizUnit', title: '사업부문코드', ...HID },
  { field: 'SpecSeq', title: '사양구조코드', ...HID },
  { field: 'SpecSerl', title: '사양순번', ...HID },
  { field: 'BomOrderSeq', title: 'BOM오더코드', ...HID },
  { field: 'BomOrderSerl', title: 'BOM오더순번', ...HID },
  // ⚠ SortKey 는 row_number() 산출값인데 tie-break 가 없어 실행마다 달라질 수 있다.
  //   식별자로 절대 쓰지 마라. 식별키는 BomOrderSeq + BomOrderSerl 이다.
  { field: 'SortKey', title: '정렬키', ...HID },
  // 표시
  { field: 'ControlNo', title: '그룹' },
  { field: 'SpecDetailName', title: '관리그룹' },
  { field: 'SpecDetailNameK', title: '사양설명' },
  { field: 'BOMLevel', title: 'BOM레벨' },
  { field: 'Chknum', title: '항번' },
  { field: 'PItemNo', title: '사양품번' },
  { field: 'ParentPartNo', title: '모품번' },
  { field: 'ItemSeq', title: '품목코드', ...HID },
  { field: 'ItemNo', title: '자재번호' },
  { field: 'ItemName', title: '자재명' },
  { field: 'UnitSeq', title: '단위코드', ...HID },
  { field: 'UnitName', title: '단위' },
  // 플래그
  { field: 'POYn', title: '구매', type: 'flag' },
  { field: 'IsStop', title: '중단', type: 'flag' },
  { field: 'PDYn', title: '생산', type: 'flag' },
  { field: 'ConsignedMatYN', title: '사급', type: 'flag' },
  // 수량
  { field: 'Qty', title: '수량', type: 'num' },
  { field: 'NeedQty1', title: '소요수량', type: 'num' },
  { field: 'OrderQty', title: '총소요수량', type: 'num' },
  // 공정/작업지시
  { field: 'ProcTypeName', title: 'POP공정흐름' },
  { field: 'WorkOrderSeq', title: '작업지시코드', ...HID },
  { field: 'WorkOrderSerl', title: '작업지시순번', ...HID },
  { field: 'WorkOrderNo', title: '작업지시번호' },
  // 🔴 원본에서 유일하게 편집 가능한 셀. 단 본 화면은 조회 전용이라 웹에서는 표시만 한다.
  //   값은 SP 계산값:
  //   CASE WHEN ISNULL(I.ItemSeq,0)=0 OR ISNULL(WORK.WorkOrderSeq,0)=0 THEN '0'
  //        WHEN (A.OrderQty - Req.Qty) <= 0 THEN '0' ELSE '1' END
  { field: 'InOutCheckYN', title: '출고요청대상', type: 'flag' },
  // 진행수량
  { field: 'OutReqQty', title: '출고요청수량', type: 'num' },
  { field: 'OutQty', title: '출고수량', type: 'num' },
  { field: 'OutReqResQty', title: '출고요청잔량', type: 'num' },
  { field: 'OutResQty', title: '출고잔량', type: 'num' },
  { field: 'OutReqNo', title: '출고요청번호' },
  { field: 'MatOutNo', title: '자재출고번호' },
  // ── CP 전용 4열 (Col 27~30) ──
  { field: 'ChildProcName', title: '공정', cpOnly: true },
  { field: 'ParentProcName', title: '부모공정', cpOnly: true },
  { field: 'ProcItemNo', title: '공정품번', cpOnly: true },
  { field: 'ProdItemNo', title: '완성품번', cpOnly: true },
]);

/** SSNew1 작업지시번호 — 9열. 첫 행은 SP 가 `'전체'` 고정행으로 UNION ALL 한다. */
export const WORKORDER_COLUMNS = Object.freeze([
  { field: 'OrderInfoSeq', title: '수주내부코드', ...HID },
  { field: 'BizUnit', title: '사업부문', ...HID },
  { field: 'SpecSeq', title: '사양구조', ...HID },
  { field: 'ModelSeq', title: '기종코드', ...HID },
  { field: 'SerialNo', title: '제작호기' },
  { field: 'WorkOrderSeq', title: '작업지시코드', ...HID },
  { field: 'WorkOrderSerl', title: '작업지시순번', ...HID },
  { field: 'WorkOrderNo', title: '작업지시번호' },
  { field: 'ProcName', title: '공정' },
]);

/** Sheet1 자재출고요청이력 (4열) / Sheet2 자재출고이력 (3열) */
export const OUTREQ_HISTORY_COLUMNS = Object.freeze([
  { field: 'OutReqNo', title: '출고요청번호' },
  { field: 'ReqDate', title: '요청일자', type: 'ymd' },
  { field: 'DeptName', title: '부서' },
  { field: 'EmpName', title: '요청자' },
]);
export const MATOUT_HISTORY_COLUMNS = Object.freeze([
  { field: 'MatOutNo', title: '자재출고번호' },
  { field: 'MatOutDate', title: '출고일자', type: 'ymd' },
  { field: 'MatOutEmpName', title: '출고자' },
]);

/** variant 에 맞는 SSNew2 컬럼 목록 (cp 가 아니면 cpOnly 제외) */
export function pbomColumnsFor(variantKey) {
  const isCp = String(variantKey).toLowerCase() === 'cp';
  return PBOM_COLUMNS.filter((c) => isCp || !c.cpOnly);
}

// ─── 🔴 정렬 — 원본 ORDER BY 에 실 PK 가 빠져 있다 ─────────────────────────────
// SP 최종 ORDER BY : SpecDetailName, SpecSerl, BOMLevel, BomOrderSerl
// 실 PK            : (SpecSeq, SpecSerl, BomOrderSeq, BomOrderSerl)
//   → **BomOrderSeq 가 ORDER BY 에 없다.** 서로 다른 BomOrderSeq 가 같은 정렬키를 가지면 동률이 되어
//     같은 입력을 2회 실행해도 행 순서가 달라진다(2003774 선례: 최대 35% 행 이동).
//   → 웹은 tie-breaker 로 BomOrderSeq 를 보강해 **표시 계층에서 결정적 순서**를 만든다.
//   ⚠ 원본 SP 는 손대지 않는다. SP 수정은 결재 대상이다.
export const SORT_KEYS = Object.freeze([
  'SpecDetailName', 'SpecSerl', 'BOMLevel', 'BomOrderSeq', 'BomOrderSerl',
]);

/** 행 상태 색상 — 원본 Lua(M3.E8 / M5.E5) 실측 규칙을 그대로 이식.
 *  판정 순서가 곧 우선순위다(뒤가 앞을 덮는다). */
export function rowState(row) {
  const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const orderQty = num(row?.OrderQty);
  const outReqQty = num(row?.OutReqQty);
  const outQty = num(row?.OutQty);
  const selectable = String(row?.InOutCheckYN ?? '').trim() === '1';

  if (orderQty - outQty <= 0 && outQty !== 0) return { code: 'OUT_DONE', label: '출고완료', color: '#ffffff', readOnly: true };
  if (orderQty - outReqQty <= 0 && outReqQty !== 0) return { code: 'REQ_DONE', label: '출고요청완료', color: '#e49684', readOnly: true };
  if (outQty !== 0) return { code: 'OUT_ING', label: '출고진행중', color: '#3cef81', readOnly: !selectable };
  if (outReqQty !== 0) return { code: 'REQ_ING', label: '출고요청진행중', color: '#fff9b6', readOnly: !selectable };
  return { code: selectable ? 'READY' : 'LOCKED', label: selectable ? '요청가능' : '대상아님', color: '', readOnly: !selectable };
}

// ─── 표시 유틸 ────────────────────────────────────────────────────────────────
export function fmtYmd(v) {
  const s = String(v ?? '').trim();
  return /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : s;
}
export function fmtNum(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n.toLocaleString('ko-KR') : (v ?? '');
}
/** nchar 패딩 제거 — `IsCon` 이 `'1 '` 로 오는 선례가 있다. */
export function trimFlag(v) {
  return String(v ?? '').trim();
}

/** 조회조건 → 쿼리스트링. 빈 값과 정의 밖 키는 제외한다. */
export function buildQueryString(params = {}, allowed = PBOM_FIELDS) {
  const sp = new URLSearchParams();
  for (const k of allowed) {
    const v = params[k];
    if (v === undefined || v === null || v === '') continue;
    sp.set(k, String(v));
  }
  return sp.toString();
}

export const ROW_CAP = 2000;
export const ROW_CAP_MAX = 10000;
/** WinForms 는 300초지만 웹은 그보다 짧게 잡는다. `_SCOMProgressTracking` 이 3,024만행을 돈다. */
export const QUERY_TIMEOUT_MS = 90_000;
