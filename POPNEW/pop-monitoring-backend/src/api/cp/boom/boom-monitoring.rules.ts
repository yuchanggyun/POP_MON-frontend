/**
 * CP 붐제관 모니터링 — 순수 규칙.
 *
 * DB·시계·요청에 손대지 않는다. 서비스가 행과 기준 시각을 넣으면 셀·배치를 돌려준다.
 * 상태 정의는 집계 뷰 `EVDM_VPDCPJegwanVirtProc` 및 외주 현황(`OutsrcStatusClient`)과 같다:
 *   완료 = `EndYN='1'` 또는 작업완료/자동종료 · 작업중 = 001 · 중단 = 002/005 · 실적 없음 = 대기.
 */
import { BOOM_FLOW, BOOM_ZONE_SET, prevZoneOf } from './boom.zones';

export const WORK_STATUS = {
  RUNNING: 2000278001,
  STOPPED: 2000278002,
  AUTO_END: 2000278003,
  DONE: 2000278004,
  IDLE: 2000278005,
} as const;

export const TEMPLATE_BOOM = 75;
export const TEMPLATE_CUT_SET = 76;
/** 붐조립 — 가상지시에 깔리지 않는 사내 공정. 계획행이 있어도 미관리(공유 계약 4) */
const EXCLUDE_PROCTYPE: ReadonlySet<number> = new Set([280]);
const MAX_STEP = 6;

/** repository 가 돌려주는 행 — 계획행 1건 + 최신 실적행(없으면 NULL) */
export interface BoomRawRow {
  VirtOrderSeq: number;
  VirtOrderNo: string;
  TemplateSeq: number;
  ModelName: string;
  SerialNo: string | null;
  OrderPlanSrt: string | null;
  OrderPlanEnd: string | null;
  Remark: string | null;
  ProcLocSeq: number;
  ProcTypeSeq: number;
  /** `TRY_CAST(ProcTypeProcNo AS int)` — 원본은 nvarchar(50) */
  ProcTypeProcNo: number | null;
  ProcTypeProcNoRaw: string | null;
  ProcName: string;
  PlanSrtDate: string | null;
  PlanEndDate: string | null;
  WorkStatus: number | null;
  WorkingSTDate: string | null;
  WorkingSTTime: string | null;
  WorkingENDDate: string | null;
  WorkingENDTime: string | null;
  EndYN: string | null;
  ToTWorkerCNT: number | null;
  ToTWorkTime: string | null;
}

export type BoomCellState = 'done' | 'running' | 'stopped' | 'waiting' | 'blocked';
export type RawState = 'done' | 'running' | 'stopped' | 'none';

/** `HH:MM` 누적 문자열 → 분. `137:40` 처럼 100시간 초과도 있다. 형식이 아니면 null(추정하지 않는다) */
export function hhmmToMinutes(s: string | null | undefined): number | null {
  const m = /^\s*(\d{1,4}):(\d{2})\s*$/.exec(s ?? '');
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function ymdToUtc(ymd: string): number {
  return Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(4, 6)) - 1, Number(ymd.slice(6, 8)));
}

/** `to − from` 일수 (둘 다 YYYYMMDD) */
export function ymdDiffDays(from: string, to: string): number {
  return Math.round((ymdToUtc(to) - ymdToUtc(from)) / 86_400_000);
}

/** 시작 일시(`YYYYMMDD`,`HHMM`)부터 `asOf` 까지 경과 분. 날짜가 없으면 null, 시각이 없으면 00:00. 비정형은 null(추정하지 않는다) */
export function elapsedMinutes(asOf: Date, ymd: string | null, hm: string | null): number | null {
  const ymdTrim = ymd?.trim() ?? '';
  const hmTrim = hm?.trim() ?? '';
  if (!ymdTrim || !/^\d{8}$/.test(ymdTrim)) return null;

  let hhmm = '0000';
  if (hmTrim) {
    const match = /^\d{4}(\d{2})?$/.test(hmTrim);
    if (!match) return null; // 비정형은 추정하지 않는다
    hhmm = hmTrim.slice(0, 4); // 6자리면 첫 4자 (HHMM)
  }

  const start = Date.UTC(
    Number(ymdTrim.slice(0, 4)), Number(ymdTrim.slice(4, 6)) - 1, Number(ymdTrim.slice(6, 8)),
    Number(hhmm.slice(0, 2)) - 9, Number(hhmm.slice(2, 4)), // KST → UTC
  );
  return Math.max(0, Math.round((asOf.getTime() - start) / 60_000));
}

/** 실적행의 원상태. `EndYN='1'` 이 진행상태보다 우선한다(구역 완료 체크가 세운다) */
export function rawState(r: BoomRawRow): RawState {
  if ((r.EndYN ?? '').trim() === '1') return 'done';
  switch (r.WorkStatus) {
    case WORK_STATUS.DONE:
    case WORK_STATUS.AUTO_END:
      return 'done';
    case WORK_STATUS.RUNNING:
      return 'running';
    case WORK_STATUS.STOPPED:
    case WORK_STATUS.IDLE:
      return 'stopped';
    default:
      return 'none';
  }
}

/** 화면에 올릴 행인가 — 호기 지시는 단(1~6)만, 세트 지시는 전부(단 축 없음). 붐조립·검사·비숫자 제외 */
export function isStepRow(r: BoomRawRow): boolean {
  if (EXCLUDE_PROCTYPE.has(r.ProcTypeSeq)) return false;
  if (!BOOM_ZONE_SET.has(r.ProcLocSeq)) return false;
  if (r.TemplateSeq === TEMPLATE_CUT_SET) return true;
  return r.ProcTypeProcNo !== null && r.ProcTypeProcNo >= 1 && r.ProcTypeProcNo <= MAX_STEP;
}

// (Task 3·4 에서 이 아래에 buildBoard / placements / 세트 토큰 함수를 더한다)
export { prevZoneOf };
