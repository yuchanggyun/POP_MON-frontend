import { escapeXml } from 'src/common/utils/xml.util';

/**
 * POP 호기별 작업 진도 현황 (/pop/unit-progress) — 순수함수 계층.
 * 원화면 PgmSeq 2003796 (FrmPDPOPProcProgressTrackBySerialNo_evdm).
 * 지표 정의·상태 판정: docs/superpowers/specs/2026-07-13-pop-unit-progress-web-design.md §3
 */

export const UNIT_PROGRESS_PGM_SEQ = 2003796;

/** READ-ONLY SP 화이트리스트 — 호기 리스트 1종만 EXEC 허용 */
export const UNIT_PROGRESS_SP = 'evdm_SPDPOPModelSerialMonthlyQuery' as const;

/** K-System 표준 조회 봉투: <ROOT><DataBlock1>…</DataBlock1></ROOT> */
export function buildEnvelope(fields: Record<string, unknown>): string {
  const inner = Object.entries(fields)
    .map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`)
    .join('');
  return `<ROOT><DataBlock1>${inner}</DataBlock1></ROOT>`;
}

/* ------------------------------------------------------------------ */
/* 원천 행 계약                                                        */
/* ------------------------------------------------------------------ */

/** SP1 evdm_SPDPOPModelSerialMonthlyQuery 결과 행 (사용 컬럼만) */
export interface RawUnitRow {
  /** ROW_NUMBER() bigint — mssql 드라이버가 문자열 반환(2026-07-14 라이브 실측) */
  QNo: number | string;
  ModelSeq: number;
  ModelName: string | null;
  SerialNo: string;
  ProdPlanNo: string;
  ProdPlanSeq: number;
  ProdPlanSrtDate: string | null;
  ProdPlanEndDate: string | null;
  RecentWorkingDate: string | null;
}

/** 호기별 완료/전체 공정 집계 행 (웹 쿼리) */
export interface RawProgressRow {
  ProdPlanSeq: number;
  total: number;
  done: number;
  /** 공정계획행 MAX(EndDate, 8자리만) — MPS 더미(특장 364일)와 달리 실질 출하예정 (2026-07-21 스펙 §0b) */
  shipDate?: string | null;
  /** 미완료(대표상태≠done) 공정 표준공수 합(분). 리스트 done과 동일 기준 */
  remainStdMin?: number | null;
}

/** 공정 계획행 (EVDM_TPDPOPDailyProdPlan ⋈ TemplateItem ⋈ ProcType ⋈ Location ⋈ BaseProcess) */
export interface RawPlanProcRow {
  PoPProcSeq: number;
  ProcTypeSeq: number;
  ProcSeq: number;
  ProcLocSeq: number | null;
  ProcLocName: string | null;
  ProcTypeName: string | null;
  ProcName: string | null;
  ProcNo: string;
  ToProcNo: string;
  SrtDate: string | null;
  SrtTime: string | null;
  EndDate: string | null;
  EndTime: string | null;
  ModelSeq: number;
  ModelName: string | null;
  SerialNo: string;
  /**
   * 표준시간(분) = EVDM_TPDPOPProcTypeItem.StdWorkTime(ProcTypeSeq+ProcSeq)를
   * TimeUnit(6050001 초/2 분/3 시/4 일)로 분 환산한 값. 표준 미등록이면 null.
   * (2026-07-15 정정: 계획 달력간격을 표준시간으로 쓰던 오류를 실제 표준공수로 교체)
   */
  StdWorkMin: number | null;
}

/** 실적행 (EVDM_TPDPOPDailyWork) */
export interface RawWorkRow {
  WorkSeq: number;
  PoPProcSeq: number;
  ProcTypeSeq: number;
  ProcSeq: number;
  WorkingSTDate: string | null;
  WorkingSTTime: string | null;
  WorkingENDDate: string | null;
  WorkingENDTime: string | null;
  ToTWorkerCNT: number | null;
  WorkStatus: number | null;
  EndYN: string | null;
  StopType: number | null;
}

/** WorkSeq별 작업분 합계 (EVDM_TPDPOPDailyWorker 'HH:MM' 합산) */
export interface RawWorkerAgg {
  WorkSeq: number;
  workMin: number;
}

/** _TPDMPSDailyProdPlan 단건 */
export interface RawMpsRow {
  ProdPlanNo: string;
  FactUnit: number;
  SrtDate: string | null;
  EndDate: string | null;
}

/* ------------------------------------------------------------------ */
/* 파싱/지표 순수함수 (스펙 §3)                                          */
/* ------------------------------------------------------------------ */

const DAY_MS = 24 * 60 * 60 * 1000;
const WORKDAY_MIN = 8 * 60; // 남은표준일수 환산 (스펙 §3)

/** 'HH:MM' → 분. 비정형 → null */
export function parseHhmmToMin(v: string | null | undefined): number | null {
  const s = (v ?? '').trim();
  const m = /^(\d{2}):(\d{2})$/.exec(s);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

export type ProcStatus = 'error' | 'done' | 'working' | 'idle';

const isDoneRow = (w: RawWorkRow): boolean =>
  (w.EndYN ?? '').trim() === '1' || w.WorkStatus === 2000278004;

const isWorkingRow = (w: RawWorkRow): boolean =>
  (w.WorkingSTDate ?? '').trim() !== '' && !isDoneRow(w);

/**
 * 공정 대표 상태 (스펙 §3.1): 이상 > 작업중 > 완료 > 미진행.
 * (단일 행 판정도 이상>완료>작업중 순이나, 대표 산정에서 작업중 행이 하나라도
 *  있으면 공정 전체는 아직 진행 중이므로 작업중이 완료보다 우선)
 */
export function procStatus(
  workRows: RawWorkRow[],
  openErrorWorkSeqs: ReadonlySet<number>,
): ProcStatus {
  if (workRows.some((w) => openErrorWorkSeqs.has(w.WorkSeq))) return 'error';
  if (workRows.some(isWorkingRow)) return 'working';
  if (workRows.some(isDoneRow)) return 'done';
  return 'idle';
}

/** 달성률 = 표준÷작업×100 (반올림). 표준 null 또는 작업 0 → null */
export function achievementPct(stdMin: number | null, workMin: number): number | null {
  if (stdMin == null || workMin <= 0) return null;
  return Math.round((stdMin / workMin) * 100);
}

export function progressPct(done: number, total: number): number {
  return total ? Math.round((done / total) * 100) : 0;
}

/** 출하 가능성: 여유(잔여-남은표준일) ≥3 높음 / ≥0 보통 / <0 위험 (스펙 §3) */
export function shipRisk(
  remainDays: number | null,
  remainStdDays: number,
): '높음' | '보통' | '위험' | '판정불가' {
  if (remainDays == null) return '판정불가';
  const margin = remainDays - remainStdDays;
  if (margin >= 3) return '높음';
  if (margin >= 0) return '보통';
  return '위험';
}

/* ------------------------------------------------------------------ */
/* 조립                                                                */
/* ------------------------------------------------------------------ */

export interface UnitListItem {
  qno: number;
  prodPlanSeq: number;
  prodPlanNo: string;
  modelSeq: number;
  modelName: string;
  serialNo: string;
  planSrtDate: string;
  planEndDate: string;
  recentWorkingDate: string;
  doneProcs: number;
  totalProcs: number;
  progressPct: number;
  /** 납기 지연 예측 (additive, 상세 shipRisk 승계 — 2026-07-21 스펙) */
  shipDate: string | null;
  remainDays: number | null;
  remainStdDays: number;
  risk: '높음' | '보통' | '위험' | '판정불가';
}

/** 호기(SerialNo) → 숫자 정렬키(비정형이면 큰 값) */
function serialSortNum(s: string | null | undefined): number {
  const t = (s ?? '').trim();
  return /^\d+$/.test(t) ? Number(t) : 999999;
}

/**
 * 호기 리스트 정렬키: 기종명 → 호기(숫자 우선, 비정형은 문자) → 생산계획번호.
 * (사용자 요청 2026-07-15) dedupe·assembleUnits 공용.
 */
function cmpUnitKey(
  aModel: string, aSerial: string, aPlanNo: string,
  bModel: string, bSerial: string, bPlanNo: string,
): number {
  const mn = aModel.localeCompare(bModel);
  if (mn) return mn;
  const sn = serialSortNum(aSerial) - serialSortNum(bSerial);
  if (sn) return sn;
  const ss = aSerial.localeCompare(bSerial);
  if (ss) return ss;
  return aPlanNo.localeCompare(bPlanNo);
}

/**
 * 작업월 범위 [from, to] 전개 → 'YYYYMM' 배열(포함). 역순이면 스왑, 최대 12개월 캡.
 * 비정형/빈값이면 빈 배열. (원본 SP는 단일 월만 받으므로 월별 반복 호출용)
 */
export function monthRange(from: string, to: string): string[] {
  const f = (from ?? '').trim();
  const t = (to ?? '').trim();
  if (!/^\d{6}$/.test(f) || !/^\d{6}$/.test(t)) return [];
  const [a, b] = f <= t ? [f, t] : [t, f];
  const out: string[] = [];
  let y = Number(a.slice(0, 4));
  let m = Number(a.slice(4, 6));
  const ey = Number(b.slice(0, 4));
  const em = Number(b.slice(4, 6));
  while ((y < ey || (y === ey && m <= em)) && out.length < 12) {
    out.push(`${y}${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

/**
 * 여러 월 SP 결과 병합: ProdPlanSeq로 중복제거(최근작업일 최대 유지) 후
 * SP와 동일 정렬(ProdPlanNo→ModelName→숫자시리얼→SerialNo)로 QNo 재부여.
 * (한 호기가 여러 월에 작업실적이 있으면 한 번만 노출)
 */
export function dedupeAndRenumber(rows: RawUnitRow[]): RawUnitRow[] {
  const byPlan = new Map<number, RawUnitRow>();
  for (const r of rows) {
    const ex = byPlan.get(r.ProdPlanSeq);
    if (!ex) {
      byPlan.set(r.ProdPlanSeq, r);
      continue;
    }
    if ((r.RecentWorkingDate ?? '').trim() > (ex.RecentWorkingDate ?? '').trim()) {
      byPlan.set(r.ProdPlanSeq, r);
    }
  }
  const uniq = [...byPlan.values()];
  uniq.sort((x, y) =>
    cmpUnitKey(
      (x.ModelName ?? '').trim(), (x.SerialNo ?? '').trim(), (x.ProdPlanNo ?? '').trim(),
      (y.ModelName ?? '').trim(), (y.SerialNo ?? '').trim(), (y.ProdPlanNo ?? '').trim(),
    ),
  );
  return uniq.map((r, i) => ({ ...r, QNo: i + 1 }));
}

/**
 * 진행률 병합 + 리스트 정렬(기종명→호기→생산계획번호) + NO 재부여.
 * SP recordset의 QNo는 순서 비보장이라 무시하고 정렬 결과의 1..N을 qno로 부여한다.
 */
export function assembleUnits(
  sp1Rows: RawUnitRow[],
  progressRows: RawProgressRow[],
  today: Date = new Date(),
): UnitListItem[] {
  const prog = new Map(progressRows.map((p) => [p.ProdPlanSeq, p]));
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const items = sp1Rows.map((r) => {
    const p = prog.get(r.ProdPlanSeq);
    const done = p?.done ?? 0;
    const total = p?.total ?? 0;
    // 납기 예측: 상세 buildSummary와 동일 산식 (shipDate 8자리만 유효, 여유 = 잔여 − 남은표준일)
    const ship = (p?.shipDate ?? '').trim();
    const shipDate = /^\d{8}$/.test(ship) ? ship : null;
    const remainDays = shipDate
      ? Math.round((ymdToDate(shipDate).getTime() - base.getTime()) / DAY_MS)
      : null;
    const remainStdDays = Math.round(((p?.remainStdMin ?? 0) / WORKDAY_MIN) * 10) / 10;
    return {
      qno: 0, // 정렬 후 재부여
      prodPlanSeq: r.ProdPlanSeq,
      prodPlanNo: (r.ProdPlanNo ?? '').trim(),
      modelSeq: r.ModelSeq,
      modelName: (r.ModelName ?? '').trim(),
      serialNo: (r.SerialNo ?? '').trim(),
      planSrtDate: (r.ProdPlanSrtDate ?? '').trim(),
      planEndDate: (r.ProdPlanEndDate ?? '').trim(),
      recentWorkingDate: (r.RecentWorkingDate ?? '').trim(),
      doneProcs: done,
      totalProcs: total,
      progressPct: progressPct(done, total),
      shipDate,
      remainDays,
      remainStdDays,
      risk: shipRisk(remainDays, remainStdDays),
    };
  });
  items.sort((a, b) =>
    cmpUnitKey(
      a.modelName, a.serialNo, a.prodPlanNo,
      b.modelName, b.serialNo, b.prodPlanNo,
    ),
  );
  return items.map((u, i) => ({ ...u, qno: i + 1 }));
}

export interface ProcCardItem {
  procTypeSeq: number;
  procTypeName: string;
  procName: string;
  status: ProcStatus;
  /** 'YYYYMMDD HH:MM' 또는 null */
  inputAt: string | null;
  outputAt: string | null;
  stdMin: number | null;
  workMin: number;
  achievementPct: number | null;
}

export interface LocationGroup {
  procLocSeq: number;
  procLocName: string;
  status: ProcStatus;
  done: number;
  total: number;
  procs: ProcCardItem[];
}

export interface WorkDetailItem {
  workSeq: number;
  modelName: string;
  serialNo: string;
  procTypeName: string;
  procName: string;
  inputAt: string | null;
  outputAt: string | null;
  workMin: number;
  workerCnt: number;
  status: ProcStatus;
}

export interface UnitDetailSummary {
  modelName: string;
  serialNo: string;
  prodPlanNo: string;
  factUnit: number;
  doneProcs: number;
  totalProcs: number;
  progressPct: number;
  /** 공정 계획 EndDate 최대 ('YYYYMMDD') 또는 null */
  shipDate: string | null;
  remainDays: number | null;
  remainStdDays: number;
  risk: '높음' | '보통' | '위험' | '판정불가';
  stdTotalMin: number | null;
  workTotalMin: number;
}

export interface UnitDetail {
  summary: UnitDetailSummary;
  locations: LocationGroup[];
  workDetails: WorkDetailItem[];
}

export interface DetailInput {
  planRows: RawPlanProcRow[];
  workRows: RawWorkRow[];
  workerAggs: RawWorkerAgg[];
  openErrorWorkSeqs: number[];
  mps: RawMpsRow | null;
}

const fmtAt = (d: string | null | undefined, t: string | null | undefined): string | null => {
  const dd = (d ?? '').trim();
  const tt = (t ?? '').trim();
  if (!/^\d{8}$/.test(dd)) return null;
  return tt ? `${dd} ${tt}` : dd;
};

const planKey = (r: { PoPProcSeq: number; ProcTypeSeq: number; ProcSeq: number }): string =>
  `${r.PoPProcSeq}-${r.ProcTypeSeq}-${r.ProcSeq}`;

/** 'YYYYMMDD' → 로컬 자정 Date */
const ymdToDate = (ymd: string): Date =>
  new Date(Number(ymd.slice(0, 4)), Number(ymd.slice(4, 6)) - 1, Number(ymd.slice(6, 8)));

/** 공정 카드 + 로케이션 부가정보 (내부 전용) */
interface CardWithLoc extends ProcCardItem {
  procLocSeq: number;
  procLocName: string;
}

/** 공정 카드 배열 생성 (수순 = planRows 정렬 유지) */
function buildCards(
  input: DetailInput,
  openErr: ReadonlySet<number>,
  minByWorkSeq: Map<number, number>,
): CardWithLoc[] {
  const workByPlan = new Map<string, RawWorkRow[]>();
  for (const w of input.workRows) {
    const k = planKey(w);
    const list = workByPlan.get(k);
    if (list) list.push(w);
    else workByPlan.set(k, [w]);
  }
  return input.planRows.map((p) => {
    const rows = workByPlan.get(planKey(p)) ?? [];
    const status = procStatus(rows, openErr);
    const started = rows
      .map((w) => fmtAt(w.WorkingSTDate, w.WorkingSTTime))
      .filter((s): s is string => s != null)
      .sort();
    const ended = rows
      .filter(isDoneRow)
      .map((w) => fmtAt(w.WorkingENDDate, w.WorkingENDTime))
      .filter((s): s is string => s != null)
      .sort();
    const workMin = rows.reduce((acc, w) => acc + (minByWorkSeq.get(w.WorkSeq) ?? 0), 0);
    const std = p.StdWorkMin; // 실제 표준공수(분) — 미등록이면 null → 표준/달성률 '–'
    return {
      procLocSeq: p.ProcLocSeq ?? 0,
      procLocName: (p.ProcLocName ?? '').trim() || '미지정',
      procTypeSeq: p.ProcTypeSeq,
      procTypeName: (p.ProcTypeName ?? '').trim(),
      procName: (p.ProcName ?? '').trim(),
      status,
      inputAt: started.length ? started[0] : null,
      outputAt: ended.length ? ended[ended.length - 1] : null,
      stdMin: std,
      workMin,
      achievementPct: achievementPct(std, workMin),
    };
  });
}

/** 로케이션 그룹핑 (등장 순서 유지) + 대표 상태 산정 */
function buildLocationGroups(cards: CardWithLoc[]): LocationGroup[] {
  const locOrder: number[] = [];
  const locMap = new Map<number, LocationGroup>();
  for (const c of cards) {
    let g = locMap.get(c.procLocSeq);
    if (!g) {
      g = { procLocSeq: c.procLocSeq, procLocName: c.procLocName, status: 'idle', done: 0, total: 0, procs: [] };
      locMap.set(c.procLocSeq, g);
      locOrder.push(c.procLocSeq);
    }
    g.total++;
    if (c.status === 'done') g.done++;
    g.procs.push({
      procTypeSeq: c.procTypeSeq, procTypeName: c.procTypeName, procName: c.procName,
      status: c.status, inputAt: c.inputAt, outputAt: c.outputAt,
      stdMin: c.stdMin, workMin: c.workMin, achievementPct: c.achievementPct,
    });
  }
  return locOrder.map((seq) => {
    const g = locMap.get(seq)!;
    const st = g.procs.map((p) => p.status);
    const status: ProcStatus = st.includes('error')
      ? 'error'
      : st.includes('working')
        ? 'working'
        : g.total > 0 && g.done === g.total
          ? 'done'
          : 'idle';
    return { ...g, status };
  });
}

/** 요약 지표 계산 (완료율/표준·작업 합계/출하 위험도) */
function buildSummary(
  cards: CardWithLoc[],
  planRows: RawPlanProcRow[],
  mps: RawMpsRow | null,
  today: Date,
): UnitDetailSummary {
  const doneProcs = cards.filter((c) => c.status === 'done').length;
  // 표준공수 합산은 공정 단위 1회 — 재계획 다행이면 카드는 여러 장이나 표준은 중복 가산하지 않는다
  // (2026-07-21 납기 게이트 실측: 553252 공정 929 계획행 2건 → 상세 +5.0일 부풀림. 리스트 DISTINCT와 정합)
  const seenStdKeys = new Set<string>();
  const stdCards = cards.filter((c, i) => {
    const k = planKey(planRows[i] ?? { PoPProcSeq: -i, ProcTypeSeq: -1, ProcSeq: -1 });
    if (seenStdKeys.has(k)) return false;
    seenStdKeys.add(k);
    return true;
  });
  const stdKnown = stdCards.filter((c) => c.stdMin != null);
  const stdTotalMin = stdKnown.length
    ? stdKnown.reduce((a, c) => a + (c.stdMin ?? 0), 0)
    : null;
  // 투입공수도 공정 단위 1회 — 중복 카드는 같은 실적행(WorkSeq)을 공유하므로 재가산하면 부풀려진다
  const workTotalMin = stdCards.reduce((a, c) => a + c.workMin, 0);
  const shipDates = planRows
    .map((p) => (p.EndDate ?? '').trim())
    .filter((d) => /^\d{8}$/.test(d));
  const shipDate = shipDates.length ? shipDates.reduce((a, b) => (a > b ? a : b)) : null;
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const remainDays = shipDate
    ? Math.round((ymdToDate(shipDate).getTime() - base.getTime()) / DAY_MS)
    : null;
  const remainStdDays =
    Math.round(
      (stdCards
        .filter((c) => c.status !== 'done')
        .reduce((a, c) => a + (c.stdMin ?? 0), 0) /
        WORKDAY_MIN) * 10,
    ) / 10;
  const first = planRows[0];
  return {
    modelName: (first?.ModelName ?? '').trim(),
    serialNo: (first?.SerialNo ?? '').trim(),
    prodPlanNo: (mps?.ProdPlanNo ?? '').trim(),
    factUnit: mps?.FactUnit ?? 0,
    doneProcs,
    totalProcs: cards.length,
    progressPct: progressPct(doneProcs, cards.length),
    shipDate,
    remainDays,
    remainStdDays,
    risk: shipRisk(remainDays, remainStdDays),
    stdTotalMin,
    workTotalMin,
  };
}

/** 표시 제외 공정 키워드 (비생산/비가동 공정) — 2026-07-15 사용자 요청 */
export const EXCLUDED_PROC_KEYWORDS = ['비가동'] as const;

/** 공정흐름유형/세부공정/로케이션명 중 어느 하나라도 제외 키워드를 포함하면 true */
export function isExcludedProc(
  procTypeName: string | null | undefined,
  procName: string | null | undefined,
  procLocName: string | null | undefined,
): boolean {
  const names = [procTypeName ?? '', procName ?? '', procLocName ?? ''];
  return EXCLUDED_PROC_KEYWORDS.some((kw) => names.some((n) => n.includes(kw)));
}

export function assembleDetail(input: DetailInput, today: Date): UnitDetail {
  // 제외 공정('비가동' 등)을 계획·실적 양쪽에서 먼저 걸러 카드/요약/작업상세 전부 일관 제외
  const planRows = input.planRows.filter(
    (p) => !isExcludedProc(p.ProcTypeName, p.ProcName, p.ProcLocName),
  );
  const keptKeys = new Set(planRows.map(planKey));
  const workRows = input.workRows.filter((w) => keptKeys.has(planKey(w)));
  const filtered: DetailInput = { ...input, planRows, workRows };

  const openErr = new Set(filtered.openErrorWorkSeqs);
  const minByWorkSeq = new Map(filtered.workerAggs.map((a) => [a.WorkSeq, a.workMin]));
  const cards = buildCards(filtered, openErr, minByWorkSeq);
  const locations = buildLocationGroups(cards);
  const summary = buildSummary(cards, filtered.planRows, filtered.mps, today);

  /* ----- 작업 상세 (실적행 플랫) ----- */
  const planByKey = new Map(filtered.planRows.map((p) => [planKey(p), p]));
  const workDetails: WorkDetailItem[] = filtered.workRows.map((w) => {
    const p = planByKey.get(planKey(w));
    return {
      workSeq: w.WorkSeq,
      modelName: (p?.ModelName ?? '').trim(),
      serialNo: (p?.SerialNo ?? '').trim(),
      procTypeName: (p?.ProcTypeName ?? '').trim(),
      procName: (p?.ProcName ?? '').trim(),
      inputAt: fmtAt(w.WorkingSTDate, w.WorkingSTTime),
      outputAt: isDoneRow(w) ? fmtAt(w.WorkingENDDate, w.WorkingENDTime) : null,
      workMin: minByWorkSeq.get(w.WorkSeq) ?? 0,
      workerCnt: w.ToTWorkerCNT ?? 0,
      status: procStatus([w], openErr),
    };
  });
  workDetails.sort((a, b) => (a.inputAt ?? '').localeCompare(b.inputAt ?? ''));

  return { summary, locations, workDetails };
}
