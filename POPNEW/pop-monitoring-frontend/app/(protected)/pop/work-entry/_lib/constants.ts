// app/(protected)/pop/work-entry/_lib/constants.ts

/** 기본 생산사업장 = 4 (ATT) — 원화면 FrmPDPOPDailyWorkNewAt_evdm은 AT 전용 변형 */
export const DEFAULT_FACT_UNIT = 4;

/** 원화면 Lua: SetTimeoutPgmMethod(5000, 'SS1Click_New') — 생산계획 5초 자동 갱신 */
export const PLANS_REFRESH_MS = 5000;

/**
 * 생산계획시작일 기본값 — 원화면 cmbSet Lua:
 * FactUnit=4(ATT): 오늘-7일 ~ 연말 / 그 외: 연초(1월이면 전년 1/1) ~ 연말
 */
export function defaultDateRange(
  factUnit: number = DEFAULT_FACT_UNIT,
  now = new Date(),
): { startDate: string; endDate: string } {
  const ymd = (d: Date) =>
    `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(
      d.getDate(),
    ).padStart(2, "0")}`;
  const endDate = `${now.getFullYear()}1231`;
  if (factUnit === 4) {
    const start = new Date(now);
    start.setDate(start.getDate() - 7);
    return { startDate: ymd(start), endDate };
  }
  const startYear =
    now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
  return { startDate: `${startYear}0101`, endDate };
}

/** YYYYMMDD → YYYY-MM-DD (그리드 날짜 셀 표기) */
export function formatYmd(v: string | null | undefined): string {
  if (!v) return "";
  const s = String(v).trim();
  if (/^\d{8}$/.test(s))
    return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  return s;
}

/** 수량 표기: 5 → "5", null → "" */
export function formatQty(v: number | null | undefined): string {
  if (v == null) return "";
  return Number.isInteger(v) ? String(v) : String(v);
}

/** 원화면 검증 메시지 (Lua 원문 그대로) */
export const MSG = {
  QTY_OVER_PLAN: "실적수량은 계획수량보다 커질 수 없습니다.",
  QTY_SUM_OVER_PLAN:
    "입력하신 실적수량과 완성수량의 합이 계획수량을 초과합니다.",
  END_NOT_STARTED: "시작되지 않은 작업은 종료 할 수 없습니다",
  STOP_NOT_STARTED: "시작되지 않은 작업은 중단 할 수 없습니다",
  SELECT_WORKER: "작업자를 선택하여 주시기 바랍니다.",
  SELECT_PROC_WORKER: "투입 작업자 내역에서 작업자를 선택 하시기 바랍니다",
  STOP_CONFIRM: "투입된 작업자 전체 작업이 중단 됩니다.\n진행하시겠습니까?",
} as const;

/** 읽기 전용 게이트 안내 (쓰기 SP 미등록 — 승인 대기) */
export const READ_ONLY_NOTICE =
  "웹 버전은 현재 읽기 전용 모드입니다.\n저장(쓰기) 경로는 운영 승인 후 활성화됩니다.";
