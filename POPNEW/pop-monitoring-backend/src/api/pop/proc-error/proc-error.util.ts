import { escapeXml } from 'src/common/utils/xml.util';

/**
 * READ-ONLY SP 화이트리스트.
 *
 * 원화면 PgmSeq 2003811 (FrmPDPOPProcErrorInfo_evdm, POP 공정이상관리)의 조회 본체 1종만 등록.
 * 2026-07-13 .206:14233/evdm sys.sql_modules 소스 전수검사 통과분 —
 * ListQuery/RelDeptQuery는 SELECT-only, Check(_SCOMCreateSeq 채번)·Save는 쓰기 SP로 제외.
 * RelDeptQuery는 ProcStopSeq 단건 시그니처라 EXEC 대신 동일 대상 인라인 SELECT로 대체.
 * (설계: docs/superpowers/specs/2026-07-13-pop-proc-error-dashboard-design.md §1)
 */
export const PROC_ERROR_SP_WHITELIST = {
  evdm_SPDPOPProcErrorListQuery: { serviceSeq: 0 },
} as const;

export type ProcErrorWhitelistedSp = keyof typeof PROC_ERROR_SP_WHITELIST;

export const PROC_ERROR_PGM_SEQ = 2003811;

/** factUnit 쿼리 예약값: 목록 조인실패(고아, FactUnit NULL) 버킷 */
export const ORPHAN_FACT_UNIT = -1;
export const ORPHAN_FACT_UNIT_NAME = '미연결';

export function assertProcErrorSpWhitelisted(
  spName: string,
): asserts spName is ProcErrorWhitelistedSp {
  if (!(spName in PROC_ERROR_SP_WHITELIST)) {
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
/* 원천 행 계약 (2026-07-13 EXEC 실측)                                   */
/* ------------------------------------------------------------------ */

/** evdm_SPDPOPProcErrorListQuery 결과 행 (사용 컬럼만 타이핑, 나머지 무시) */
export interface RawErrorRow {
  ProcStopSeq: number;
  StopType: number;
  StopTypeName: string | null;
  /** SP가 CONVERT(VARCHAR(10), …, 120) — 'yyyy-mm-dd' 또는 null */
  StopDate: string | null;
  StopTime: string | null;
  ClosedDate: string | null;
  ClosedTime: string | null;
  StopRemark: string | null;
  ProcTypeSeq: number | null;
  ProcTypeName: string | null;
  ProcSeq: number | null;
  ProcName: string | null;
  /** DailyWorker/DailyWork 조인실패(고아 17건 실측) 시 null */
  FactUnit: number | null;
  ProdPlanNo: string | null;
  ModelSeq: number | null;
  ModelName: string | null;
  SerialNo: string | null;
  EmpSeq: number | null;
  EmpName: string | null;
}

/** EVDM_TPDPOPProcErrorResult ⋈ _TDADept 인라인 SELECT 행 */
export interface RawDeptRow {
  ProcStopSeq: number;
  ToDeptSeq: number;
  DeptName: string | null;
  /** '1' = 해당 부서 해제(처리완료) */
  ProcErrorYN: string | null;
  ReceivedDate: string | null;
  CompletionDueDate: string | null;
  ClosedDate: string | null;
}

/* ------------------------------------------------------------------ */
/* 파생 순수함수                                                        */
/* ------------------------------------------------------------------ */

const DAY_MS = 24 * 60 * 60 * 1000;

/** 'yyyy-mm-dd' → 오늘까지 경과일수. 파싱 불가면 null */
export function agingDays(
  stopDate: string | null | undefined,
  today: Date,
): number | null {
  const s = (stopDate ?? '').trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((base.getTime() - d.getTime()) / DAY_MS);
}

export const AGING_BUCKETS = ['0-29d', '30-89d', '90-179d', '180d+'] as const;
export type AgingBucket = (typeof AGING_BUCKETS)[number];

/** 실측 쿼리와 동일 정의의 경과일수 버킷 */
export function agingBucket(days: number): AgingBucket {
  if (days < 30) return '0-29d';
  if (days < 90) return '30-89d';
  if (days < 180) return '90-179d';
  return '180d+';
}

/**
 * FactUnit 서버측 후처리 필터.
 * SP @FactUnit 필터는 고아(FactUnit NULL) 행을 배제하므로 항상 전체 EXEC 후 여기서 거른다.
 * 0/undefined=전체, >0=해당 사업장, ORPHAN_FACT_UNIT(-1)=고아만.
 */
export function filterByFactUnit(
  rows: RawErrorRow[],
  factUnit: number | undefined,
): RawErrorRow[] {
  if (!factUnit) return rows;
  if (factUnit === ORPHAN_FACT_UNIT) {
    return rows.filter((r) => r.FactUnit == null);
  }
  return rows.filter((r) => r.FactUnit === factUnit);
}

/* ------------------------------------------------------------------ */
/* 대시보드 조립                                                        */
/* ------------------------------------------------------------------ */

export interface DashboardDeptStatus {
  deptSeq: number;
  deptName: string;
  procErrorYN: string;
  receivedDate: string | null;
  completionDueDate: string | null;
  closedDate: string | null;
}

export interface DashboardRow {
  procStopSeq: number;
  stopDate: string | null;
  stopTime: string;
  agingDays: number | null;
  isClosed: boolean;
  closedDate: string | null;
  stopType: number;
  stopTypeName: string;
  stopRemark: string;
  factUnit: number;
  factUnitName: string;
  procTypeName: string;
  procName: string;
  prodPlanNo: string;
  modelName: string;
  serialNo: string;
  empName: string;
  depts: DashboardDeptStatus[];
}

export interface DashboardResult {
  summary: {
    total: number;
    open: number;
    closed: number;
    /** 종결/전체 (전체 0이면 0) */
    processRate: number;
    /** 접수기록 보유 부서행 수 (현재 실측 0 — 워크플로우 미가동 지표) */
    receivedCnt: number;
    /** 미결 중 최장 경과일 */
    maxAgingDays: number | null;
    lastStopDate: string | null;
  };
  factUnits: { factUnit: number; factUnitName: string; cnt: number }[];
  byStopType: {
    stopType: number;
    name: string;
    cnt: number;
    openCnt: number;
  }[];
  monthly: { ym: string; cnt: number }[];
  aging: { bucket: AgingBucket; cnt: number }[];
  byDept: { deptSeq: number; deptName: string; cnt: number; openCnt: number }[];
  rows: DashboardRow[];
}

function isClosedRow(r: RawErrorRow): boolean {
  return (r.ClosedDate ?? '').trim() !== '';
}

/**
 * FactUnit 버킷 카운트 (사업장 오름차순, 미연결(-1)은 마지막).
 * 대시보드 탭은 필터와 무관한 전체 분포가 필요해 service가 전체 행으로 별도 호출한다.
 */
export function factUnitBuckets(
  rows: RawErrorRow[],
  factUnitNames: Map<number, string>,
): { factUnit: number; factUnitName: string; cnt: number }[] {
  const map = new Map<
    number,
    { factUnit: number; factUnitName: string; cnt: number }
  >();
  for (const r of rows) {
    const key = r.FactUnit ?? ORPHAN_FACT_UNIT;
    const entry = map.get(key) ?? {
      factUnit: key,
      factUnitName:
        r.FactUnit == null
          ? ORPHAN_FACT_UNIT_NAME
          : (factUnitNames.get(r.FactUnit) ?? String(r.FactUnit)),
      cnt: 0,
    };
    entry.cnt++;
    map.set(key, entry);
  }
  return [...map.values()].sort(
    (a, b) =>
      (a.factUnit === ORPHAN_FACT_UNIT ? Infinity : a.factUnit) -
      (b.factUnit === ORPHAN_FACT_UNIT ? Infinity : b.factUnit),
  );
}

/** ProcStopSeq 중복 first-wins dedupe (DailyWorker 조인 fan-out 방어) */
function dedupeByProcStopSeq(rows: RawErrorRow[]): RawErrorRow[] {
  const seen = new Set<number>();
  const out: RawErrorRow[] = [];
  for (const r of rows) {
    if (seen.has(r.ProcStopSeq)) continue;
    seen.add(r.ProcStopSeq);
    out.push(r);
  }
  return out;
}

export function assembleDashboard(
  errorRows: RawErrorRow[],
  deptRows: RawDeptRow[],
  factUnitNames: Map<number, string>,
  today: Date,
): DashboardResult {
  const rows = dedupeByProcStopSeq(errorRows);

  const deptsBySeq = new Map<number, RawDeptRow[]>();
  for (const d of deptRows) {
    const list = deptsBySeq.get(d.ProcStopSeq);
    if (list) list.push(d);
    else deptsBySeq.set(d.ProcStopSeq, [d]);
  }

  const factUnitName = (fu: number | null): string =>
    fu == null ? ORPHAN_FACT_UNIT_NAME : (factUnitNames.get(fu) ?? String(fu));

  /* ----- rows ----- */
  const dashRows: DashboardRow[] = rows.map((r) => {
    const closed = isClosedRow(r);
    return {
      procStopSeq: r.ProcStopSeq,
      stopDate: r.StopDate,
      stopTime: (r.StopTime ?? '').trim(),
      agingDays: closed ? null : agingDays(r.StopDate, today),
      isClosed: closed,
      closedDate: r.ClosedDate,
      stopType: r.StopType,
      stopTypeName: (r.StopTypeName ?? '').trim(),
      stopRemark: (r.StopRemark ?? '').trim(),
      factUnit: r.FactUnit ?? ORPHAN_FACT_UNIT,
      factUnitName: factUnitName(r.FactUnit),
      procTypeName: (r.ProcTypeName ?? '').trim(),
      procName: (r.ProcName ?? '').trim(),
      prodPlanNo: (r.ProdPlanNo ?? '').trim(),
      modelName: (r.ModelName ?? '').trim(),
      serialNo: (r.SerialNo ?? '').trim(),
      empName: (r.EmpName ?? '').trim(),
      depts: (deptsBySeq.get(r.ProcStopSeq) ?? []).map((d) => ({
        deptSeq: d.ToDeptSeq,
        deptName: (d.DeptName ?? '').trim(),
        procErrorYN: (d.ProcErrorYN ?? '0').trim(),
        receivedDate: d.ReceivedDate,
        completionDueDate: d.CompletionDueDate,
        closedDate: d.ClosedDate,
      })),
    };
  });
  // 미결(경과 내림차순) → 종결 순
  dashRows.sort((a, b) => {
    if (a.isClosed !== b.isClosed) return a.isClosed ? 1 : -1;
    return (b.agingDays ?? -1) - (a.agingDays ?? -1);
  });

  /* ----- summary ----- */
  const openRows = dashRows.filter((r) => !r.isClosed);
  const openAging = openRows
    .map((r) => r.agingDays)
    .filter((d): d is number => d != null);
  const stopDates = dashRows
    .map((r) => r.stopDate ?? '')
    .filter((s) => s !== '');
  const receivedCnt = deptRows.filter(
    (d) => (d.ReceivedDate ?? '').trim() !== '',
  ).length;

  /* ----- 분포 ----- */
  const byStopTypeMap = new Map<
    number,
    { stopType: number; name: string; cnt: number; openCnt: number }
  >();
  const monthlyMap = new Map<string, number>();
  const agingMap = new Map<AgingBucket, number>();
  for (const r of dashRows) {
    const st = byStopTypeMap.get(r.stopType) ?? {
      stopType: r.stopType,
      name: r.stopTypeName,
      cnt: 0,
      openCnt: 0,
    };
    st.cnt++;
    if (!r.isClosed) st.openCnt++;
    byStopTypeMap.set(r.stopType, st);

    const ym = (r.stopDate ?? '').slice(0, 7);
    if (ym.length === 7) monthlyMap.set(ym, (monthlyMap.get(ym) ?? 0) + 1);

    if (!r.isClosed && r.agingDays != null) {
      const bucket = agingBucket(r.agingDays);
      agingMap.set(bucket, (agingMap.get(bucket) ?? 0) + 1);
    }
  }

  const byDeptMap = new Map<
    number,
    { deptSeq: number; deptName: string; cnt: number; openCnt: number }
  >();
  for (const d of deptRows) {
    const entry = byDeptMap.get(d.ToDeptSeq) ?? {
      deptSeq: d.ToDeptSeq,
      deptName: (d.DeptName ?? '').trim(),
      cnt: 0,
      openCnt: 0,
    };
    entry.cnt++;
    if ((d.ProcErrorYN ?? '0').trim() !== '1') entry.openCnt++;
    byDeptMap.set(d.ToDeptSeq, entry);
  }

  return {
    summary: {
      total: dashRows.length,
      open: openRows.length,
      closed: dashRows.length - openRows.length,
      processRate: dashRows.length
        ? (dashRows.length - openRows.length) / dashRows.length
        : 0,
      receivedCnt,
      maxAgingDays: openAging.length ? Math.max(...openAging) : null,
      lastStopDate: stopDates.length
        ? stopDates.reduce((a, b) => (a > b ? a : b))
        : null,
    },
    factUnits: factUnitBuckets(rows, factUnitNames),
    byStopType: [...byStopTypeMap.values()].sort((a, b) => b.cnt - a.cnt),
    monthly: [...monthlyMap.entries()]
      .map(([ym, cnt]) => ({ ym, cnt }))
      .sort((a, b) => a.ym.localeCompare(b.ym)),
    aging: AGING_BUCKETS.filter((b) => agingMap.has(b)).map((bucket) => ({
      bucket,
      cnt: agingMap.get(bucket) ?? 0,
    })),
    byDept: [...byDeptMap.values()].sort(
      (a, b) => b.openCnt - a.openCnt || b.cnt - a.cnt,
    ),
    rows: dashRows,
  };
}
