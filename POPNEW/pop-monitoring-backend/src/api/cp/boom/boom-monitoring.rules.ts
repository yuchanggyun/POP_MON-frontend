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

export interface BoomUnit {
  orderSeq: number;
  orderNo: string;
  model: string;
  serial: string;
  isSet: boolean;
  /** 계획 단수 = MAX(단). 세트는 null */
  steps: number | null;
  planSrt: string | null;
  planEnd: string | null;
  remark: string | null;
}

export interface BoomCell {
  orderSeq: number;
  zone: number;
  step: number | null;
  state: BoomCellState;
  planSrt: string | null;
  planEnd: string | null;
  actSt: string | null;
  actEnd: string | null;
  workerCnt: number | null;
  /** 완료: ToTWorkTime(HH:MM)→분 · 작업중: 경과분 · 없으면 null */
  workMin: number | null;
  waitDays: number | null;
  waitBasis: 'prev' | 'plan' | null;
  /** 계획 시작일이 기준일보다 미래(「예정」 표기) */
  planFuture: boolean;
  /** 실적 종료일 = 기준일 */
  doneToday: boolean;
}

export interface BoomBoard {
  units: BoomUnit[];
  cells: BoomCell[];
  /** 검사·붐조립·비숫자 순번으로 제외된 행 수 — 감추지 않고 응답에 싣는다 */
  dropped: number;
}

export interface BuildCtx {
  asOf: Date;
  /** 서버 오늘(Asia/Seoul) YYYYMMDD */
  todayYmd: string;
  /** 기준일 — realtime/status 는 todayYmd, daily 는 선택일 */
  dateYmd: string;
}

const cellKey = (zone: number, step: number | null) => `${zone}|${step ?? 'S'}`;

/** rawState의 순위 (높을수록 우선) */
function rawStateRank(state: RawState): number {
  switch (state) {
    case 'done': return 4;
    case 'running': return 3;
    case 'stopped': return 2;
    case 'none': return 1;
  }
}

/**
 * 행 → 호기·셀. 대기일수는 **선행 구역 같은 단의 완료일** 기준(사용자 결정 2026-09-08).
 * 첫 구역은 계획 시작일 기준. 선행 미완 = `blocked`(일수 없음). 선행이 EndYN 만 세워 완료일이 없으면 계획일 폴백.
 * 같은 (구역,단) 중복 행은 rawState 순위가 높은 것으로 결정적으로 접는다.
 */
export function buildBoard(rows: BoomRawRow[], ctx: BuildCtx): BoomBoard {
  const byOrder = new Map<number, BoomRawRow[]>();
  let dropped = 0;
  for (const r of rows) {
    if (!isStepRow(r)) { dropped += 1; continue; }
    const list = byOrder.get(r.VirtOrderSeq) ?? [];
    list.push(r);
    byOrder.set(r.VirtOrderSeq, list);
  }

  const units: BoomUnit[] = [];
  const cells: BoomCell[] = [];

  for (const [orderSeq, list] of byOrder) {
    const head = list[0];
    const isSet = head.TemplateSeq === TEMPLATE_CUT_SET;
    const stepNos = isSet ? [] : list.map((r) => r.ProcTypeProcNo ?? 0);
    units.push({
      orderSeq,
      orderNo: head.VirtOrderNo,
      model: (head.ModelName ?? '').trim(),
      serial: (head.SerialNo ?? '').trim(),
      isSet,
      steps: isSet ? null : Math.max(0, ...stepNos) || null,
      planSrt: head.OrderPlanSrt,
      planEnd: head.OrderPlanEnd,
      remark: head.Remark,
    });

    // 중복 (구역,단) 행은 done 우선으로 접고 dropped 로 센다 — 감추지 않는다
    const raw = new Map<string, BoomRawRow>();
    for (const r of list) {
      const key = cellKey(r.ProcLocSeq, isSet ? null : r.ProcTypeProcNo);
      const existing = raw.get(key);
      if (existing) {
        const existingRank = rawStateRank(rawState(existing));
        const currentRank = rawStateRank(rawState(r));
        if (currentRank > existingRank) {
          raw.set(key, r);
          dropped += 1;
        } else {
          dropped += 1;
        }
      } else {
        raw.set(key, r);
      }
    }

    const present = new Set(list.map((r) => r.ProcLocSeq));
    const collapsedList = Array.from(raw.values());

    for (const r of collapsedList) {
      const step = isSet ? null : r.ProcTypeProcNo;
      const rs = rawState(r);
      const base: Omit<BoomCell, 'state' | 'waitDays' | 'waitBasis' | 'planFuture'> = {
        orderSeq,
        zone: r.ProcLocSeq,
        step,
        planSrt: r.PlanSrtDate,
        planEnd: r.PlanEndDate,
        actSt: r.WorkingSTDate,
        actEnd: r.WorkingENDDate,
        workerCnt: r.ToTWorkerCNT,
        workMin:
          rs === 'running'
            ? elapsedMinutes(ctx.asOf, r.WorkingSTDate, r.WorkingSTTime)
            : hhmmToMinutes(r.ToTWorkTime),
        doneToday: rs === 'done' && r.WorkingENDDate === ctx.dateYmd,
      };

      if (rs !== 'none') {
        cells.push({ ...base, state: rs, waitDays: null, waitBasis: null, planFuture: false });
        continue;
      }

      const prevZone = prevZoneOf(r.ProcLocSeq, present);
      const prev = prevZone === null ? undefined : raw.get(cellKey(prevZone, step));
      const planWait = (): BoomCell => {
        const p = r.PlanSrtDate;
        const diff = p && /^\d{8}$/.test(p) ? ymdDiffDays(p, ctx.dateYmd) : null;
        return {
          ...base,
          state: 'waiting',
          waitDays: diff === null ? null : Math.max(0, diff),
          waitBasis: 'plan',
          planFuture: diff !== null && diff < 0,
        };
      };

      if (prevZone === null || prev === undefined) {
        cells.push(planWait()); // 첫 구역(또는 선행 계획행 자체가 없음)
        continue;
      }
      if (rawState(prev) !== 'done') {
        cells.push({ ...base, state: 'blocked', waitDays: null, waitBasis: null, planFuture: false });
        continue;
      }
      const end = prev.WorkingENDDate;
      if (end && /^\d{8}$/.test(end)) {
        cells.push({
          ...base,
          state: 'waiting',
          waitDays: Math.max(0, ymdDiffDays(end, ctx.dateYmd)),
          waitBasis: 'prev',
          planFuture: false,
        });
      } else {
        cells.push(planWait()); // 선행이 EndYN 만 세워 완료일이 없다
      }
    }
  }

  return { units, cells, dropped };
}

export type BoomPage = 'realtime' | 'daily' | 'status';
export interface BoomPlacement { zone: number; orderSeq: number }

const STATE_RANK: Record<BoomCellState, number> = { running: 0, stopped: 1, waiting: 2, blocked: 3, done: 4 };

function cellsOf(board: BoomBoard, orderSeq: number, zone: number): BoomCell[] {
  return board.cells.filter((c) => c.orderSeq === orderSeq && c.zone === zone);
}

function inPage(page: BoomPage, cs: BoomCell[], dateYmd: string): boolean {
  switch (page) {
    case 'realtime':
      return cs.some((c) => c.state === 'running' || c.state === 'stopped' || c.doneToday);
    case 'daily':
      return cs.some((c) => c.actSt === dateYmd || c.actEnd === dateYmd);
    case 'status':
      return cs.some((c) => c.state !== 'done');
  }
}

/** 블록 안 순위: running > stopped > waiting(대기일수 큰 순) > blocked > 전부 done. 동률은 기종 → 호기 */
function rankKey(cs: BoomCell[]): [number, number] {
  const best = Math.min(...cs.map((c) => STATE_RANK[c.state]));
  const wait = Math.max(0, ...cs.filter((c) => c.state === 'waiting').map((c) => c.waitDays ?? 0));
  return [best, -wait];
}

const cmpText = (a: string, b: string) => a.localeCompare(b, 'ko', { numeric: true });

/**
 * 페이지별 배치 — 어느 블록(구역)에 어느 호기를 놓는가. 배치 안 순서가 곧 화면 순서다.
 * 필터는 카드를 놓을지만 정한다; 카드 안 칩은 호기의 전 단을 그린다(trimBoard 가 셀을 보존).
 */
export function placeUnits(page: BoomPage, board: BoomBoard, dateYmd: string): BoomPlacement[] {
  // 단일 패스로 (orderSeq, zone) 인덱스 구축
  const byUnitZone = new Map<string, BoomCell[]>();
  for (const c of board.cells) {
    const key = `${c.orderSeq}|${c.zone}`;
    const list = byUnitZone.get(key) ?? [];
    list.push(c);
    byUnitZone.set(key, list);
  }

  const out: BoomPlacement[] = [];
  for (const zone of BOOM_FLOW) {
    const ranked: { orderSeq: number; key: [number, number]; model: string; serial: string }[] = [];
    for (const u of board.units) {
      const key = `${u.orderSeq}|${zone}`;
      const cs = byUnitZone.get(key) ?? [];
      if (cs.length === 0 || !inPage(page, cs, dateYmd)) continue;
      ranked.push({ orderSeq: u.orderSeq, key: rankKey(cs), model: u.model, serial: u.serial });
    }
    ranked.sort((a, b) =>
      a.key[0] - b.key[0] || a.key[1] - b.key[1] || cmpText(a.model, b.model) || cmpText(a.serial, b.serial),
    );
    for (const r of ranked) {
      out.push({ zone, orderSeq: r.orderSeq });
    }
  }
  return out;
}

/** 어느 블록에든 놓인 호기만 남긴다 — 그 호기의 셀은 전 구역·전 단 보존 */
export function trimBoard(board: BoomBoard, placements: BoomPlacement[]): BoomBoard {
  const keep = new Set(placements.map((p) => p.orderSeq));
  return {
    units: board.units.filter((u) => keep.has(u.orderSeq)),
    cells: board.cells.filter((c) => keep.has(c.orderSeq)),
    dropped: board.dropped,
  };
}

export interface SetMember { model: string; no: number }

/**
 * 세트 Remark 토큰 `[호기=61RZ#0086~0089,42CXN#0124]` → 구성 호기.
 * `tools/cp_boom_register/cut_rules.parse_members_token` 을 그대로 옮겼다(정본 파서와 규칙 동일).
 */
export function parseMembersToken(remark: string | null | undefined): SetMember[] {
  const MAX_RANGE = 200;
  const m = /\[호기=([^\]]+)\]/.exec(remark ?? '');
  if (!m) return [];
  const out: SetMember[] = [];
  for (const part of m[1].split(',')) {
    const mm = /^\s*([A-Za-z0-9]+)#(\d+)(?:~(\d+))?\s*$/.exec(part);
    if (!mm) continue;
    const a = Number(mm[2]);
    const b = Number(mm[3] ?? mm[2]);
    // 범위가 너무 크거나 역순이면 건너뜀
    if (b < a || b - a + 1 > MAX_RANGE) continue;
    for (let n = a; n <= b; n += 1) out.push({ model: mm[1].toUpperCase(), no: n });
  }
  return out;
}

/** 호기 지시의 SerialNo(순수 숫자, 4자리 패딩) → 정수. 세트(`K…`)·비숫자는 null */
export function unitSerialNo(serial: string | null | undefined): number | null {
  const s = (serial ?? '').trim();
  return /^\d+$/.test(s) ? Number(s) : null;
}

/** 이 호기가 세트 구성원인가 — 기종 규칙 `CP{시트기종}_붐제관`(origin_rule 정본) */
export function setMatchesUnit(members: SetMember[], unit: { model: string; serial: string }): boolean {
  const no = unitSerialNo(unit.serial);
  if (no === null) return false;
  const model = unit.model.trim().toUpperCase();
  return members.some((mb) => `CP${mb.model}_붐제관`.toUpperCase() === model && mb.no === no);
}

export { prevZoneOf };
