import { createHash } from 'node:crypto';
import {
  checkDateRange as checkRange,
  RangeCheckResult,
} from 'src/common/utils/date-range.util';
import { escapeXml } from 'src/common/utils/xml.util';

/**
 * READ-ONLY SP 화이트리스트.
 *
 * 원화면 PgmSeq 2002757 (자재출고요청품목조회_evdm / FrmPDSFCWorkReportList_evdm)의
 * 조회 본체 1종만 등록한다.
 *
 * 체인 실측(= chain_dump.py 2002757 §[2]):
 *   PgmMethodSeq=1, MiServiceSeq=2000384 → ProcessServiceSeq=2000385, MethodSeq=1
 *     → EVDM_SPDMMOutReqItemListQuery   (OrderSeq 1, 메인 조회)
 *     → evdm_SPDMMCurStockQuery         (OrderSeq 2, 현재고 보강 — 메인 SP가 StockQty를
 *                                        이미 반환하므로 웹에서는 미호출)
 *
 * ⚠ 등재 금지(쓰기·상태변경 체인):
 *   EVDM_SPDMMOutReqOutCheck / EVDM_SPDMMOutReqOutCheckAll (일괄출고체크),
 *   _SCOMConfirm* (확정), _SPDMMOutProc*Save, _SPDMMOutReqCancel,
 *   evdm_SPDMMOutRepItemStopRemarkSave
 *   → 1차 배치는 조회 전용이다. 저장 SP를 여기에 추가하는 순간 게이트가 무력화된다.
 *
 * ⚠ 동명이형 SP 함정: EVDM_SPDMMOutReqItemListQuery_New / _test / _kkk / _yy 등
 *   유사명 SP가 68개 존재한다. 실호출은 위 체인으로 확정한 것 하나뿐이다.
 *
 * (근거: docs/erp-mm-out-web/recon/2026-07-28-mm-out-menu-recon.md §3.3)
 */
export const MM_OUT_REQ_ITEM_SP_WHITELIST = {
  // ★ 웹은 **`_WEB` 사본**을 호출한다 (사장 결재분, 2026-07-28 19:53 생성).
  //   원본은 최종 SELECT 2곳 모두 `ORDER BY`가 없어(L548·L574) 반환 순서가 비결정적이다.
  //   사본은 결정적 `ORDER BY` + `TOP (@TopN)` 만 추가했고 원본은 무손상이다
  //   (정의 해시 before/after `cd8cbae8380132d7` 동일 확인).
  //   ⚠ 원본으로 되돌리면 페이징 무결성(QA Q1)이 즉시 깨진다.
  EVDM_SPDMMOutReqItemListQuery_WEB: { serviceSeq: 2000385 },
  // ── 조회조건 코드헬프 (전부 조회 전용) ──────────────────────────────
  // 생산사업장 — work-matout 모듈과 동일 codeHelpSeq
  _SCACodeHelpFactUnit: { codeHelpSeq: 60001 },
  // 요청부서 / 요청자 / 창고(입고·출고 공용)
  //   메타 근거: _TCAPgmControlsCodeHelpInfo 의 동일 ControlName 연결 분포
  //     txtDeptName → 10010 (9/9 일치) · txtEmpName → 10009 (9/9) · txtWHName → 10006
  //   probe 확증: 343행/4ms · 2,936행/1,750ms · 396행/16ms
  _SCACodeHelpDept: { codeHelpSeq: 10010 },
  _SCACodeHelpEmp: { codeHelpSeq: 10009 },
  _SCACodeHelpWH: { codeHelpSeq: 10006 },
} as const;

/**
 * ★ 코드헬프 파라미터 계약 — 실측으로 확정(추측 아님).
 *
 * `_SCACodeHelpFactUnit`은 DefQueryOption=1·Keyword=''로 동작하지만,
 * Dept/Emp/WH는 **DefQueryOption=0 이고 Keyword가 '%' 여야** 결과가 나온다.
 * 빈 Keyword로는 4×3×2 전 조합에서 0행이었다 — 이 한 글자가 핵심이다.
 * (파라미터 조합 매트릭스 probe: .tmp/mm-out-web/tools/k4_ch_matrix.py)
 */
export const CODE_HELP_DEF_QUERY_OPTION = 0;
export const CODE_HELP_KEYWORD_ALL = '%';

/**
 * 사원 코드헬프는 2,936행/1.75초다. 전량 전송을 막기 위해 최소 키워드를 요구한다.
 * (부서 343행/4ms·창고 396행/16ms는 전량 로드해도 무해)
 */
export const EMP_SEARCH_MIN_KEYWORD = 1;

export type MmOutReqItemWhitelistedSp =
  keyof typeof MM_OUT_REQ_ITEM_SP_WHITELIST;

/**
 * ★ SP 내부에 `IF @PgmSeq IN (5536,5538)` 분기가 존재한다(접수자용 화면일 때
 * 로그인 사원의 관리창고로 결과를 제한). 원화면과 동일 결과를 얻으려면 반드시
 * 이 값을 고정 전달해야 한다. (recon §3.5 C1)
 */
export const MM_OUT_REQ_ITEM_PGM_SEQ = 2002757;

/**
 * 이 화면이 조회하는 회사. SP 호출·사전 COUNT가 **같은 값**을 써야 한다.
 * 세 군데에 흩어져 1로 박혀 있던 것을 한 곳으로 모은다 —
 * 한쪽만 바뀌면 COUNT와 SP가 다른 모집단을 세게 되고, 게이트가 조용히 무의미해진다.
 */
export const MM_OUT_REQ_ITEM_COMPANY_SEQ = 1;

/** 조회기간 상한 (일). SP 실측 9.67초 → 무제한 기간 허용 시 타임아웃 상시화 */
/**
 * 조회기간 단일 상한(일) — **비용 게이트가 아니라 입력 위생**이다.
 * 비용은 사전 COUNT 가 직접 재므로, 여기서는 명백히 무의미한 입력만 거른다.
 * 366일 = 1년. 그 이상은 이 화면의 업무 용도에 없다.
 */
export const MM_OUT_REQ_ITEM_MAX_RANGE_DAYS = 366;

/**
 * ★ 생산사업장 필수 (설계 스펙 §4 P3).
 *
 * 원화면 컨트롤 `txtFactUnitName`의 `DefaultValue='CNST_FACTUNIT'` — 즉 원화면은
 * **특정 생산사업장이 지정된 상태로 열린다**(사내 233개 컨트롤이 쓰는 표준 상수).
 * 웹이 이를 '전체(0)'로 열면 원화면보다 훨씬 넓은 범위를 조회하게 된다.
 *
 * 실측(2026-07 1개월):
 *   FactUnit=4 →  1,665행 /   7.5초
 *   FactUnit=0 → 24,029행 / 104.4초  ← 풀 타임아웃(30초) 초과, 조회 자체가 실패
 *
 * → 전체 조회를 허용하면 첫 조회부터 실패한다. 사업장 지정을 강제한다.
 */
export const MM_OUT_REQ_ITEM_FACT_UNIT_REQUIRED = true;

/* ------------------------------------------------------------------ */
/* ★ 행 예산 게이트 (R02 · 설계자1 R02 회신 §① 채택)                     */
/* ------------------------------------------------------------------ */

/**
 * ★ 2026-07-29 이관 — 행 예산은 `mm-out-req-item.cost-model.ts` 의
 *   `MM_OUT_REQ_ITEM_COST.budget` 하나만 존재한다.
 *   예산 상수가 두 벌 공존하면 한쪽만 고쳐진다(R05에서 실제로 그럴 뻔했다).
 */

/**
 * 사업장별 조회기간 상한(일).
 *
 * **표본 범위: 2026-06-01 ~ 06-07 (7일) 실측** — 31일로 재면 측정 자체가 타임아웃난다.
 * (설계자1 §7.3: 대장에 `근거(실측)·표본 범위`를 반드시 함께 적을 것)
 *
 * | FactUnit | 행/일 | 상한 | 7일 실측 |
 * |---|---:|---:|---|
 * | 3 특장 | 1,290 | **4** | 9,029행 / 28.8초 |
 * | 2 CPT | 385 | **15** | 2,692행 / 9.1초 |
 * | 4 ATT | 187 | 31 | 1,309행 / 4.9초 |
 * | 15 | 11 | 31 | 75행 / 1.8초 |
 * | 6 RD | 1 | 31 | 6행 / 0.1초 |
 * | 5·9·10·16 | 0 | 31 | 0행 |
 *
 * ⚠ 표에 없는 사업장은 `MM_OUT_REQ_ITEM_FALLBACK_RANGE_DAYS`(보수값)를 쓴다.
 *   신규 사업장이 생겼는데 밀도를 모르는 채 31일을 열어주면 P1이 그대로 재발한다.
 */
/**
 * ★ 2026-07-29 폐지 — 사업장별 고정 기간 상한표.
 *
 * 이 표(FU=2 15일 · FU=3 **4일** · 나머지 31일)는 `_WEB` 사본 개정 **전**의
 * SP 성능으로 잡은 값이다. 개정 후 같은 조회가 15배 빨라지면서
 * 이 표만 남으면 **이득을 그대로 되돌린다** — 실제로 FU=3 작업일 31일 조회가
 * 실측 10.2초인데 8ms 만에 "최대 4일"로 거절됐다.
 *
 * 애초에 기간은 비용의 **대리변수**였다. 지금은 비용을 사전 COUNT 로 **직접 잰다**
 * (L 0.03~0.3초 · W 0.006~0.15초). 대리변수와 실측이 충돌하면 실측이 이긴다.
 *
 * 그래서 사업장별 표를 없애고 단일 상한 하나만 남긴다. 이 상한은 비용 게이트가
 * 아니라 **입력 위생**이다 — 10년치 같은 무의미한 입력을 COUNT 이전에 거른다.
 */
export const MM_OUT_REQ_ITEM_MAX_RANGE_DAYS_BY_FACT_UNIT: Readonly<
  Record<number, number>
> = Object.freeze({});

/* ------------------------------------------------------------------ */
/* ★ 코드 화이트리스트 (QA Q11 — 무효 코드가 조용히 0행이 되는 것 차단)     */
/* ------------------------------------------------------------------ */

/** 진행상태 `_TDASMinor` 6036: 1작성 2확정 3진행중 4완료 5중단 / 6=미완료 묶음(1+2+3) */
export const PROG_STATUS_CODES = [
  0, 6036001, 6036002, 6036003, 6036004, 6036005, 6036006,
] as const;

/**
 * 출고구분 `_TDASMinor` 6044. 2002757에서 유효한 값은 2개뿐이다 —
 * 나머지(6044005 프로젝트출고·6044010 프로젝트반품 등)는 SP 411·559행이 구조적으로 제외한다.
 * (QA Q14 정정 — R01에서 "코드명을 찾지 못함"이라 쓴 것은 `_TDAUMinor`만 본 오류)
 */
export const USE_TYPE_CODES = [0, 6044001, 6044002] as const;

/** 사업장별 조회기간 상한(일)을 돌려준다. 미측정이면 폴백. */
export function maxRangeDaysFor(factUnit?: number): number {
  // 사업장별 분기를 없앴다 — 비용 판정은 사전 COUNT(L·W)가 한다.
  // 여기 남은 상한은 **입력 위생**이다: 무의미하게 넓은 기간을 COUNT 이전에 거른다.
  void factUnit;
  return MM_OUT_REQ_ITEM_MAX_RANGE_DAYS;
}

/** 예상 행수(관측·경고용). 밀도 미측정이면 null */
export const MM_OUT_REQ_ITEM_ROWS_PER_DAY: Readonly<Record<number, number>> =
  Object.freeze({
    2: 385,
    3: 1290,
    4: 187,
    5: 0,
    6: 1,
    9: 0,
    10: 0,
    15: 11,
    16: 0,
  });

export function estimateRows(
  factUnit: number | undefined,
  days: number,
): number | null {
  if (!factUnit) return null;
  const d = MM_OUT_REQ_ITEM_ROWS_PER_DAY[factUnit];
  return d === undefined ? null : Math.round(d * days);
}

/** 생산사업장 미지정 시 사용자 노출 메시지 */
export const MM_OUT_REQ_ITEM_FACT_UNIT_MSG =
  '생산사업장을 선택하세요. (전체 조회는 응답이 100초를 넘어 지원하지 않습니다)';

/* ------------------------------------------------------------------ */
/* ★ S-10 — 페이징 표준형 (총괄 확정 2026-07-28)                          */
/* ------------------------------------------------------------------ */

/**
 * SQL이 잘라주는 행수 상한(TOP N).
 *
 * ✅ **`_WEB` 사본 SP 배포 완료(2026-07-28 19:53, 사장 결재분) → 상한이 실재한다.**
 *
 * 이 값은 사본 `EVDM_SPDMMOutReqItemListQuery_WEB`의 `@TopN` 기본값과 **같은 숫자**여야
 * 한다. 다르면 `atCap` 판정이 어긋난다(앱은 6,000에서 잘렸다고 보는데 SQL은 안 자름).
 *
 * 사본이 원본과 다른 점은 **딱 4가지**뿐이다(그 외 한 글자도 손대지 않았다):
 *   ① 프로시저 이름   ② `@TopN INT = 6000` 파라미터 추가(기본값 있어 기존 호출 호환)
 *   ③ 최종 SELECT 2곳(L548 IF / L574 ELSE)에 `TOP (@TopN)`
 *   ④ 같은 2곳에 결정적 `ORDER BY`
 *
 * 검증 실측(2026-07-28):
 *   - 결과 동등성  원본 2,452행 == 사본 2,452행, 73컬럼 동일
 *   - 정렬 결정성  3회 실행 행 순서 **완전 동일**
 *   - 정렬키 유일  고유 2,452 / 전체 2,452 (중복 0)
 *   - TOP N 동작   10/200/1000 전부 정확히 N행 + 정렬 상위 N과 일치
 *
 * ⚠ **앱에서 잘라 `atCap`을 흉내내지 않는다.** 앱 절단은
 *   ① S-10이 금지한 재절단이고 ② DB 비용을 1ms도 줄이지 못하며 ③ 거짓 신호를 준다.
 *   이제는 SQL이 실제로 자르므로 흉내낼 필요가 없다.
 */
export const MM_OUT_REQ_ITEM_SP_TOP_N: number | null = 6000;

/**
 * 요청별 실행 상한(S-08) — 분포 비의존 방어선.
 *
 * 실측 근거(.206/evdm 2026-07-28 18:58, 게이트가 허용하는 상한 구간):
 *   | 조건 | 행수 | 실행시간 |
 *   |---|---:|---:|
 *   | FU=4 ATT 31일 |  2,409 |  8,072ms |
 *   | FU=6 RD  31일 |  4,006 | 13,436ms |
 *   | FU=2 CPT 15일 |  5,741 | 17,631ms |
 *   | FU=3 특장 4일 |  9,027 | 29,663ms |  ← 상한을 **정확히 지킨** 조회
 *   | FU=15    31일 |    385 |  2,939ms |
 *   → p50 8.1초 / p95 29.7초
 *
 * ⚠ **S-08이 요구하는 "p95×3"(=89초)은 이 화면에서 만족시킬 수 없다. 미준수 상태다.**
 *
 *   이유가 값 선택의 문제가 아니라는 점이 중요하다:
 *     - 풀 전역 상한이 30,000ms다(`MSSQL_REQUEST_TIMEOUT`). 요청별 상한은 그보다 짧아야
 *       의미가 있다 — 풀이 먼저 끊으면 서버측 SP는 계속 도는 채 커넥션만 회수되고,
 *       사용자는 사유를 알 수 없는 500만 본다(R02 R1에서 실제로 그랬다: 클라이언트 30초
 *       500 / SP는 62.6초·84.8초까지 계속 실행).
 *     - 그런데 **정상 사용 p95가 이미 29.7초**다(FU=3 특장, 게이트 상한 4일).
 *       즉 30초 아래의 어떤 값도 이 조회를 자른다. p95를 담는 상한은 존재하지 않는다.
 *
 *   → 25,000ms는 "30초에 사유 없는 500"을 "25초에 사유 있는 400"으로 바꾸는 값이다.
 *     FU=3의 상한 조회(29.7초)는 이제 잘린다. 다만 그 조회는 전환 전에도 풀 상한과의
 *     여유가 1.1%(29.663/30.000)뿐이라 부하가 조금만 얹혀도 실패하던 자리다.
 *     **없던 기능이 사라진 것이 아니라, 불안정하던 것이 명확해진 것이다.**
 *
 *   근본 해법은 둘 중 하나이며 **총괄 결정 사항**이다:
 *     (a) 이 라우트의 풀 상한을 올리고 요청별 상한을 p95×3에 맞춘다
 *     (b) R02가 남긴 행 예산 게이트 재설계(사전 COUNT 게이트)로 p95 자체를 낮춘다
 *   K개발4 의견: (b). (a)는 느린 조회를 더 오래 붙잡아 커넥션 고갈 위험을 키운다.
 */
export const MM_OUT_REQ_ITEM_TIMEOUT_MS = Number(
  process.env.MM_OUT_REQ_ITEM_TIMEOUT_MS ?? 25_000,
);

export function assertMmOutReqItemSpWhitelisted(
  spName: string,
): asserts spName is MmOutReqItemWhitelistedSp {
  if (!(spName in MM_OUT_REQ_ITEM_SP_WHITELIST)) {
    throw new Error(`SP not whitelisted (read-only gate): ${spName}`);
  }
}

/** K-System 표준 조회 봉투: <ROOT><DataBlock1>…</DataBlock1></ROOT> */
export function buildEnvelope(fields: Record<string, unknown>): string {
  const inner = Object.entries(fields)
    .map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`)
    .join('');
  return `<ROOT><DataBlock1>${inner}</DataBlock1></ROOT>`;
}

/* ------------------------------------------------------------------ */
/* 조회기간 검증 — 공용 유틸 재사용                                       */
/* ------------------------------------------------------------------ */

export { parseYmd } from 'src/common/utils/date-range.util';
export type { RangeCheckResult };

/**
 * 조회기간 검증 — 형식 / 역전 / 상한(31일).
 * 원화면에는 없는 제약이며, 9.67초 SP를 웹에서 안전하게 열기 위한 의도적 차이다.
 * (설계 스펙 §9 A4 승인 항목)
 */
export function checkDateRange(
  from: string | undefined,
  to: string | undefined,
  maxDays: number = MM_OUT_REQ_ITEM_MAX_RANGE_DAYS,
): RangeCheckResult {
  return checkRange(from, to, maxDays);
}

/* ------------------------------------------------------------------ */
/* 원천 행 계약 — probe 실측 73컬럼                                      */
/* (sp_probe.py EVDM_SPDMMOutReqItemListQuery 2000385 2002757)          */
/* ------------------------------------------------------------------ */

/** SP 원본 결과 행 (PascalCase) */
export interface RawMmOutReqItemRow {
  IDX_NO: number | null;
  IsStop: string | null;
  IsStopRemark: string | null;
  IsConfirm: string | null;
  ReqDate: string | null;
  OutReqNo: string | null;
  DeptName: string | null;
  EmpName: string | null;
  WorkOrderNo: string | null;
  AssyItemName: string | null;
  AssyItemNo: string | null;
  AssyItemSpec: string | null;
  AssyUnitName: string | null;
  ProcName: string | null;
  OrderQty: number | null;
  WorkDate: string | null;
  ItemName: string | null;
  ItemNo: string | null;
  ItemSeq: number | null;
  Spec: string | null;
  UnitName: string | null;
  Qty: number | null;
  UseTypeName: string | null;
  ProgStatus: string | null;
  ProgStatusSeq: number | null;
  ProgQty: number | null;
  LeftQty: number | null;
  Remark: string | null;
  FactUnit: number | null;
  FactUnitName: string | null;
  OutReqSeq: number | null;
  OutReqGoodSerl: number | null;
  OutReqItemSerl: number | null;
  UseType: number | null;
  DeptSeq: number | null;
  IsReturn: string | null;
  Rfactor: number | null;
  PJTName: string | null;
  PJTNo: string | null;
  WBSName: string | null;
  PJTSeq: number | null;
  WBSSeq: number | null;
  OutWHSeq: number | null;
  InWHSeq: number | null;
  OutWHName: string | null;
  InWHName: string | null;
  ProdPlanNo: string | null;
  RealLotNo: string | null;
  WorkCenterSeq: number | null;
  WorkCenterName: string | null;
  MatOutType: number | null;
  MatOutTypeName: string | null;
  CustSeq: number | null;
  CustName: string | null;
  CustName1: string | null;
  StockQty: number | null;
  IsOutSide: string | null;
  SupplyContCustSeq: number | null;
  ItemClassName: string | null;
  ModelFrom: string | number | null;
  ModelTo: string | number | null;
  WorkOrderSeq: number | null;
  WorkOrderSerl: number | null;
  ProductDate: string | null;
  InQty: number | null;
  BomRemark: string | null;
  GoodItemSeq: number | null;
  Location: string | null;
  Price: number | null;
  Amt: number | null;
  Memo6: string | null;
  OutCheck: string | null;
  ConsignedMatYN: string | null;
  // ⚠ 원화면 그리드 정의에는 '납품거래처'(DelvCustName, Col 72)가 있으나
  //   SP 결과셋은 이 컬럼을 반환하지 않는다(parity int spec이 검출). 화면 Lua가
  //   별도로 채우는 것으로 추정 — 1차 범위 제외. 임의로 되살리면 계약이 깨진다.
}

/** 웹 화면 표시용 행 (camelCase) — 날짜류는 'YYYYMMDD' 문자열 그대로 유지 */
export interface MmOutReqItemRow {
  idxNo: number | null;
  isStop: string | null;
  isStopRemark: string | null;
  isConfirm: string | null;
  reqDate: string | null;
  outReqNo: string | null;
  deptName: string | null;
  empName: string | null;
  workOrderNo: string | null;
  assyItemName: string | null;
  assyItemNo: string | null;
  assyItemSpec: string | null;
  assyUnitName: string | null;
  procName: string | null;
  orderQty: number | null;
  workDate: string | null;
  itemName: string | null;
  itemNo: string | null;
  itemSeq: number | null;
  spec: string | null;
  unitName: string | null;
  qty: number | null;
  useTypeName: string | null;
  progStatus: string | null;
  progStatusSeq: number | null;
  progQty: number | null;
  leftQty: number | null;
  remark: string | null;
  factUnit: number | null;
  factUnitName: string | null;
  outReqSeq: number | null;
  outReqGoodSerl: number | null;
  outReqItemSerl: number | null;
  useType: number | null;
  deptSeq: number | null;
  isReturn: string | null;
  rfactor: number | null;
  pjtName: string | null;
  pjtNo: string | null;
  wbsName: string | null;
  pjtSeq: number | null;
  wbsSeq: number | null;
  outWHSeq: number | null;
  inWHSeq: number | null;
  outWHName: string | null;
  inWHName: string | null;
  prodPlanNo: string | null;
  realLotNo: string | null;
  workCenterSeq: number | null;
  workCenterName: string | null;
  matOutType: number | null;
  matOutTypeName: string | null;
  custSeq: number | null;
  custName: string | null;
  custName1: string | null;
  stockQty: number | null;
  isOutSide: string | null;
  supplyContCustSeq: number | null;
  itemClassName: string | null;
  modelFrom: string | null;
  modelTo: string | null;
  workOrderSeq: number | null;
  workOrderSerl: number | null;
  productDate: string | null;
  inQty: number | null;
  bomRemark: string | null;
  goodItemSeq: number | null;
  location: string | null;
  price: number | null;
  amt: number | null;
  memo6: string | null;
  outCheck: string | null;
  consignedMatYN: string | null;
}

/**
 * 문자열 정규화 — 원화면 그리드는 NCHAR 패딩을 트림해 보여준다.
 * ModelFrom/ModelTo처럼 SP가 숫자로 반환하는 컬럼이 있어 number/boolean도 허용하고,
 * object류는 '[object Object]'가 새어나가지 않도록 null로 떨어뜨린다.
 */
function s(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return null;
}

/** 수치 정규화 — mssql 드라이버가 decimal을 string으로 줄 수 있어 방어 */
function n(v: unknown): number | null {
  if (v == null || v === '') return null;
  const num = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(num) ? num : null;
}

/** SP 원본 행 → 웹 표시 행 순수 매핑 (테스트 대상) */
export function mapMmOutReqItemRow(raw: RawMmOutReqItemRow): MmOutReqItemRow {
  return {
    idxNo: n(raw.IDX_NO),
    isStop: s(raw.IsStop),
    isStopRemark: s(raw.IsStopRemark),
    isConfirm: s(raw.IsConfirm),
    reqDate: s(raw.ReqDate),
    outReqNo: s(raw.OutReqNo),
    deptName: s(raw.DeptName),
    empName: s(raw.EmpName),
    workOrderNo: s(raw.WorkOrderNo),
    assyItemName: s(raw.AssyItemName),
    assyItemNo: s(raw.AssyItemNo),
    assyItemSpec: s(raw.AssyItemSpec),
    assyUnitName: s(raw.AssyUnitName),
    procName: s(raw.ProcName),
    orderQty: n(raw.OrderQty),
    workDate: s(raw.WorkDate),
    itemName: s(raw.ItemName),
    itemNo: s(raw.ItemNo),
    itemSeq: n(raw.ItemSeq),
    spec: s(raw.Spec),
    unitName: s(raw.UnitName),
    qty: n(raw.Qty),
    useTypeName: s(raw.UseTypeName),
    progStatus: s(raw.ProgStatus),
    progStatusSeq: n(raw.ProgStatusSeq),
    progQty: n(raw.ProgQty),
    leftQty: n(raw.LeftQty),
    remark: s(raw.Remark),
    factUnit: n(raw.FactUnit),
    factUnitName: s(raw.FactUnitName),
    outReqSeq: n(raw.OutReqSeq),
    outReqGoodSerl: n(raw.OutReqGoodSerl),
    outReqItemSerl: n(raw.OutReqItemSerl),
    useType: n(raw.UseType),
    deptSeq: n(raw.DeptSeq),
    isReturn: s(raw.IsReturn),
    rfactor: n(raw.Rfactor),
    pjtName: s(raw.PJTName),
    pjtNo: s(raw.PJTNo),
    wbsName: s(raw.WBSName),
    pjtSeq: n(raw.PJTSeq),
    wbsSeq: n(raw.WBSSeq),
    outWHSeq: n(raw.OutWHSeq),
    inWHSeq: n(raw.InWHSeq),
    outWHName: s(raw.OutWHName),
    inWHName: s(raw.InWHName),
    prodPlanNo: s(raw.ProdPlanNo),
    realLotNo: s(raw.RealLotNo),
    workCenterSeq: n(raw.WorkCenterSeq),
    workCenterName: s(raw.WorkCenterName),
    matOutType: n(raw.MatOutType),
    matOutTypeName: s(raw.MatOutTypeName),
    custSeq: n(raw.CustSeq),
    custName: s(raw.CustName),
    custName1: s(raw.CustName1),
    stockQty: n(raw.StockQty),
    isOutSide: s(raw.IsOutSide),
    supplyContCustSeq: n(raw.SupplyContCustSeq),
    itemClassName: s(raw.ItemClassName),
    modelFrom: s(raw.ModelFrom),
    modelTo: s(raw.ModelTo),
    workOrderSeq: n(raw.WorkOrderSeq),
    workOrderSerl: n(raw.WorkOrderSerl),
    productDate: s(raw.ProductDate),
    inQty: n(raw.InQty),
    bomRemark: s(raw.BomRemark),
    goodItemSeq: n(raw.GoodItemSeq),
    location: s(raw.Location),
    price: n(raw.Price),
    amt: n(raw.Amt),
    memo6: s(raw.Memo6),
    outCheck: s(raw.OutCheck),
    consignedMatYN: s(raw.ConsignedMatYN),
  };
}

/* ------------------------------------------------------------------ */
/* 코드헬프 행 계약 — probe 실측 컬럼 기준                                */
/* ------------------------------------------------------------------ */

export interface RawDeptRow {
  BeDeptSeq: number;
  BeDeptName: string | null;
  IsUse?: string | null;
}
export interface DeptRow {
  deptSeq: number;
  deptName: string | null;
  isUse: string | null;
}

export interface RawEmpRow {
  EmpSeq: number;
  EmpName: string | null;
  EmpID?: string | null;
  DeptName?: string | null;
}
export interface EmpRow {
  empSeq: number;
  empName: string | null;
  empId: string | null;
  deptName: string | null;
}

export interface RawWarehouseRow {
  WHSeq: number;
  WHName: string | null;
  FactUnitName?: string | null;
  WHKindName?: string | null;
}
export interface WarehouseRow {
  whSeq: number;
  whName: string | null;
  factUnitName: string | null;
  whKindName: string | null;
}

export function mapDeptRow(raw: RawDeptRow): DeptRow {
  return {
    deptSeq: n(raw.BeDeptSeq) ?? 0,
    deptName: s(raw.BeDeptName),
    isUse: s(raw.IsUse),
  };
}

export function mapEmpRow(raw: RawEmpRow): EmpRow {
  return {
    empSeq: n(raw.EmpSeq) ?? 0,
    empName: s(raw.EmpName),
    empId: s(raw.EmpID),
    deptName: s(raw.DeptName),
  };
}

export function mapWarehouseRow(raw: RawWarehouseRow): WarehouseRow {
  return {
    whSeq: n(raw.WHSeq) ?? 0,
    whName: s(raw.WHName),
    factUnitName: s(raw.FactUnitName),
    whKindName: s(raw.WHKindName),
  };
}

/* ------------------------------------------------------------------ */
/* ★ 행 식별키 (페이징 무결성 검증용)                                     */
/* ------------------------------------------------------------------ */

/**
 * 행을 유일하게 식별하는 비즈니스 키.
 *
 * 유일성 근거: G11에서 4개 기간·사업장(2,459 / 18,433 / 15,842 / 1,293행)에 대해
 * 중복 0으로 실측했다. `IDX_NO`는 유일하긴 하나 **SP가 실행마다 새로 매기는 순번**이라
 * 재실행 간 비교에 쓸 수 없다 — 그래서 비즈니스 키를 쓴다.
 *
 * 용도:
 *   - G1-1 페이징 순회 무결성 테스트의 PK (전 페이지 순회 집합 = 전체 집합)
 *   - 화면 그리드의 React key
 * 용도가 아닌 것: **정렬**. 앱 계층 정렬은 S-01이 금지한다(아래 참조).
 */
export function mmOutReqItemRowKey(row: MmOutReqItemRow): string {
  return [
    row.outReqSeq ?? -1,
    row.outReqGoodSerl ?? -1,
    row.outReqItemSerl ?? -1,
    row.itemSeq ?? -1,
  ].join('-');
}

/* ------------------------------------------------------------------ */
/* ★ 결과 동등성 다이제스트 — 휘발 열 제외 (R19 §3 P2, 2026-07-29)        */
/* ------------------------------------------------------------------ */

/**
 * 동등성 비교(개정 전/후 · 원본 ↔ `_WEB` 사본)에서 **제외해야 하는 열**.
 *
 * `IDX_NO`는 SP가 임시테이블에 적재하며 매기는 순번이라 **실행계획이 바뀌면 값이 바뀐다.**
 * 실측(2026-07-29, 안 B `OPTION(RECOMPILE)` 적용본 vs R06 배포본, 같은 조건 2,452행):
 *   값이 다른 열 = **1개 / 전체 73개** — `IDX_NO` 2,451행 불일치(행0: planB=26 vs R06=0),
 *   나머지 72열은 값·순서 완전 일치.
 * 이 한 열 때문에 전체 행 해시가 3케이스에서 어긋나 **거짓 「결과 불일치」** 가 떴다.
 * 넣어두면 실행계획이 바뀔 때마다 경보가 울려 **진짜 차이가 소음에 묻힌다.**
 *
 * ⚠ 화면 표시·React key 용도의 `idxNo`는 그대로 유효하다. 제외 대상은 **동등성 판정**뿐이다.
 * (근거: docs/erp-mm-out-web/R19-외부검증-재기동요청-룰교체.md §3 P2)
 */
export const MM_OUT_REQ_ITEM_VOLATILE_COLUMNS: readonly string[] = ['IDX_NO'];

/** `IDX_NO` ↔ `idxNo` 표기 차이를 흡수한다 (parity int spec의 norm과 동일 규약) */
const normColumnName = (c: string): string => c.replace(/_/g, '').toLowerCase();

const VOLATILE_COLUMN_SET = new Set(
  MM_OUT_REQ_ITEM_VOLATILE_COLUMNS.map(normColumnName),
);

/** 동등성 판정에서 제외되는 열인가 — Raw(PascalCase)·웹(camelCase) 양쪽에 적용된다 */
export function isMmOutReqItemVolatileColumn(column: string): boolean {
  return VOLATILE_COLUMN_SET.has(normColumnName(column));
}

/** null과 문자열 'null'이 같은 값으로 뭉개지지 않도록 타입 태그를 붙여 직렬화한다 */
function serializeCell(v: unknown): string {
  if (v === null || v === undefined) return '\u0000';
  if (v instanceof Date) return `D${v.toISOString()}`;
  if (typeof v === 'number') return `N${v}`;
  if (typeof v === 'boolean') return `B${String(v)}`;
  return `S${String(v)}`;
}

/**
 * 결과셋 동등성 다이제스트 (sha256 hex).
 *
 * - **열 순서에는 둔감**하다(키를 정렬해 직렬화). 열 순서는 계약이 아니다.
 * - **행 순서에는 민감**하다. S-10에서 순서는 SQL이 정하므로, 순서가 바뀌면 그것 자체가
 *   회귀다(`ORDER BY` 유실 검출).
 * - 휘발 열(`MM_OUT_REQ_ITEM_VOLATILE_COLUMNS`)은 제외한다.
 *
 * Raw 행(PascalCase)·웹 행(camelCase) 어느 쪽이든 받는다. 단 **같은 표기끼리** 비교할 것 —
 * 키 이름이 직렬화에 포함되므로 표기가 다르면 다이제스트도 당연히 달라진다.
 */
export function mmOutReqItemEquivDigest(
  rows: readonly Record<string, unknown>[],
): string {
  const h = createHash('sha256');
  for (const row of rows) {
    const keys = Object.keys(row)
      .filter((k) => !isMmOutReqItemVolatileColumn(k))
      .sort();
    h.update(keys.map((k) => `${k}=${serializeCell(row[k])}`).join('\u001f'));
    h.update('\u001e');
  }
  return h.digest('hex');
}

/* ------------------------------------------------------------------ */
/* ★ 앱 계층 정렬은 제거했다 (S-01 / S-10, 2026-07-28)                   */
/* ------------------------------------------------------------------ */
//
// 이전에는 `sortMmOutReqItemRows()`로 앱에서 정렬한 뒤 slice 했다. 그것은
// "페이지마다 SP 재실행 + 메모리 절단"이라는 **금지된 형태를 유지한 채**
// 증상(중복·누락)만 덮는 처치였다. 실행 자체가 페이지 수만큼 반복되는 문제는 그대로였다
// (FU=3 4일 9,027행 = 46페이지 → 29.7초 × 46 ≈ 22.7분의 DB 시간).
//
// S-10 표준형에서 순서는 **SQL이 정한다.** 앱은 SP가 준 순서를 그대로 전달한다.
// 이 화면의 SP에는 살아있는 `ORDER BY`가 없으므로, 정렬 자체는 `_WEB` 사본 SP가
// 배포돼야 생긴다(총괄 결재 대기). 그때까지 표시 순서는 SP가 주는 순서다.
//
// 무결성은 정렬이 아니라 **스냅샷 1회 조회**가 보장한다 —
// 한 번 받은 배열을 화면이 나눠 보여줄 뿐이므로 중복·누락이 원리적으로 생기지 않는다.
// 이 성질은 `mm-out-req-item.paging.spec.ts`(G1-1)가 SP 실행 횟수까지 세어 검증한다.

/* ------------------------------------------------------------------ */
/* ★ Q8 — LIKE 와일드카드 이스케이프                                      */
/* ------------------------------------------------------------------ */

/**
 * SP는 사용자 입력을 `LIKE @p + '%'` 형태로 쓴다. 입력에 `%`·`_`·`[`가 들어오면
 * 패턴 문자로 해석돼 **조건이 조용히 무효화**된다(QA Q8).
 * T-SQL `LIKE`는 `ESCAPE` 절 없이도 `[]`로 리터럴화할 수 있다.
 */
export function escapeLikeLiteral(v: string): string {
  return v.replace(/[[%_]/g, (c) => `[${c}]`);
}

/** 합계 — parity 게이트/화면 푸터에서 쓰는 주요 수량·금액 집계 */
export interface MmOutReqItemTotals {
  qty: number;
  progQty: number;
  leftQty: number;
  amt: number;
}

export function sumMmOutReqItemRows(
  rows: MmOutReqItemRow[],
): MmOutReqItemTotals {
  return rows.reduce<MmOutReqItemTotals>(
    (acc, r) => ({
      qty: acc.qty + (r.qty ?? 0),
      progQty: acc.progQty + (r.progQty ?? 0),
      leftQty: acc.leftQty + (r.leftQty ?? 0),
      amt: acc.amt + (r.amt ?? 0),
    }),
    { qty: 0, progQty: 0, leftQty: 0, amt: 0 },
  );
}
