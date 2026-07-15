import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { AtMonitoringRepository } from './at-monitoring.repository';
import { AtFactUnitQueryDto } from './dto/request';
import {
  AtCarryoverFossilPlanDto,
  AtCarryoverSummaryDto,
  AtLocationResponseDto,
  AtPlanRowResponseDto,
  AtProcRowResponseDto,
  AtProcStatusResponseDto,
  AtWorkTimeRowResponseDto,
} from './dto/response';
import {
  AtGridRowDbDto,
  AtPlanRowDbDto,
  AtProcRowDbDto,
  AtWorkTimeDbDto,
} from './dto/internal/at-monitoring.db.dto';

import {
  MAX_PLANS_PER_LOCATION,
  applyPlanCap,
  classifyCarryover,
  matchPlansForProcStatus,
} from './at-monitoring.selection.util';
import {
  DELIVERY_BASELINE_DAYS,
  DELIVERY_THRESHOLD_DAYS,
  buildDeliveryRiskByPlan,
  deliveryPlanKey,
  summarizeDeliveryRisk,
} from './at-monitoring.risk.util';

/** AT 브레이커 라인 공장단위 (실측: FactUnit=4) */
const DEFAULT_FACT_UNIT = 4;
/**
 * 플랜 스윕 시작일 (고정 origin — POP AT 운영 개시 이전).
 * 계획일 롤링 윈도우가 아닌 고정 origin인 이유: (i) 계획일이 오래돼도
 * 최근 작업활동이 있는 살아있는 이월을 포착해야 하고 (실측 사례
 * AT202509240003 — 계획 292일 전, 최종 작업 3일 전), (ii) fossil
 * 카운트/목록은 전수 집계가 필요하다. 스윕 행수는 로케이션 합산 ~2,000행
 * (2026-07-13 실측) — TTL 캐시 + in-flight 공유로 흡수.
 */
const PLAN_SWEEP_START_YMD = '20250101';
/** 매 리빌드마다 공정상세를 새로 조회하는 신선윈도우 (금일 포함 과거 일수) */
const FRESH_WINDOW_DAYS = 14;
/**
 * 이월 fossil 무활동 컷 (일) — 사용자 결정 2026-07-13.
 * 기준일 = 마지막 POP 작업활동일(없으면 계획일). 컷 이내면 살아있는
 * 이월로 대기 뷰 포함, 넘으면 fossil (공정상세 미조회, 카운트/목록만).
 */
const CARRYOVER_IDLE_CUTOFF_DAYS = 60;
/**
 * proc-status 서버 캐시 TTL (ms) — 다중 클라이언트 SP 폭주 방지.
 * 30s: 공정행 배치화(2026-07-15)로 리빌드가 1~2s대로 내려가 TTL 내
 * 완료가 보장되므로 수동 조회 연타/다중 클라이언트가 캐시를 확실히 히트한다
 * (기존 15s는 FU3/FU4 리빌드가 TTL을 초과해 캐시 무력화됐음).
 */
const PROC_STATUS_CACHE_TTL_MS = 30_000;

const toYmd = (date: Date): string => {
  const y = String(date.getFullYear()).padStart(4, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
};

const toNumber = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const toTrimmed = (value: unknown): string =>
  value == null ? '' : String(value).trim();

const mapPlanRow = (row: AtPlanRowDbDto): AtPlanRowResponseDto => ({
  prodPlanSeq: toNumber(row.ProdPlanSeq),
  prodPlanNo: toTrimmed(row.ProdPlanNo),
  procLocSeq: toNumber(row.ProcLocSeq),
  modelSeq: toNumber(row.ModelSeq),
  modelName: toTrimmed(row.ModelName),
  serialNo: toTrimmed(row.SerialNo),
  itemSeq: row.ItemSeq == null ? null : toNumber(row.ItemSeq),
  itemNo: toTrimmed(row.ItemNo),
  itemName: toTrimmed(row.ItemName),
  plannedQty: toNumber(row.PlannedQty),
  actualQty: toNumber(row.ActualQty),
  workStatusName: toTrimmed(row.WorkStatusName),
});

const mapProcRow = (row: AtProcRowDbDto): AtProcRowResponseDto => ({
  prodPlanSeq: toNumber(row.ProdPlanSeq),
  prodPlanNo: toTrimmed(row.ProdPlanNo),
  procLocSeq: toNumber(row.ProcLocSeq),
  modelSeq: toNumber(row.ModelSeq),
  modelName: toTrimmed(row.ModelName),
  serialNo: toTrimmed(row.SerialNo),
  procTypeProcNo:
    row.ProcTypeProcNo == null ? null : toTrimmed(row.ProcTypeProcNo),
  procTypeSeq: row.ProcTypeSeq == null ? null : toNumber(row.ProcTypeSeq),
  procTypeName: toTrimmed(row.ProcTypeName),
  procSeq: row.ProcSeq == null ? null : toNumber(row.ProcSeq),
  procName: toTrimmed(row.ProcName),
  workStatusName: toTrimmed(row.WorkStatusName) || '미진행',
  procError: toTrimmed(row.ProcErrorYN) !== '',
  workingStDate:
    row.WorkingSTDate == null ? null : toTrimmed(row.WorkingSTDate),
  workingEndDate:
    row.WorkingENDDate == null ? null : toTrimmed(row.WorkingENDDate),
  startDate: row.StartDate == null ? null : toTrimmed(row.StartDate),
  totalWorkingHour:
    row.TotalWorkingHour == null ? null : toTrimmed(row.TotalWorkingHour),
  plannedQty: toNumber(row.PlannedQty),
  completedQty: toNumber(row.CompletedQty),
});

const mapWorkTimeRow = (row: AtWorkTimeDbDto): AtWorkTimeRowResponseDto => ({
  workSeq: toNumber(row.WorkSeq),
  prodPlanSeq: toNumber(row.ProdPlanSeq),
  prodPlanNo: toTrimmed(row.ProdPlanNo),
  procTypeSeq: row.ProcTypeSeq == null ? null : toNumber(row.ProcTypeSeq),
  procTypeName: toTrimmed(row.ProcTypeName),
  procSeq: row.ProcSeq == null ? null : toNumber(row.ProcSeq),
  procName: toTrimmed(row.ProcName),
  workingDate: toTrimmed(row.WorkingDate),
  workingHourFr: toTrimmed(row.WorkingHourFr),
  workingHourTo: toTrimmed(row.WorkingHourTo),
  totalWorkingHour: toTrimmed(row.TotalWorkingHour),
  empName: toTrimmed(row.EmpName),
  workStatus: toNumber(row.WorkStatus),
});

type ProcStatusCacheEntry = {
  expiresAt: number;
  promise: Promise<AtProcStatusResponseDto>;
};

/** fossil 상태 집계 우선순위 (로케이션별 상이 시 가장 진행된 상태 대표) */
const FOSSIL_STATUS_PRIORITY = ['작업중', '공정이상', '부분진행', '미진행'];

const parseYmd = (ymd: string): Date | null => {
  if (!/^\d{8}$/.test(ymd)) return null;
  return new Date(
    Number(ymd.slice(0, 4)),
    Number(ymd.slice(4, 6)) - 1,
    Number(ymd.slice(6, 8)),
  );
};

const daysBetweenYmd = (fromYmd: string, to: Date): number => {
  const from = parseYmd(fromYmd);
  if (!from) return 0;
  const today = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.max(
    0,
    Math.round((today.getTime() - from.getTime()) / 86_400_000),
  );
};

@Injectable()
export class AtMonitoringService {
  private readonly procStatusCache = new Map<number, ProcStatusCacheEntry>();
  /** 최근 리빌드의 fossil 목록 (carryover-fossil API 응답 원천) */
  private readonly fossilPlansCache = new Map<
    number,
    AtCarryoverFossilPlanDto[]
  >();

  constructor(
    private readonly repository: AtMonitoringRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AtMonitoringService.name);
  }

  private resolveFactUnit(query: AtFactUnitQueryDto): number {
    return query.factUnit ?? DEFAULT_FACT_UNIT;
  }

  /** 금일 작업 카드 그리드 (raw PROC_* row — 구버전 /api/TodatAT 동일) */
  async findTodayGrid(query: AtFactUnitQueryDto): Promise<AtGridRowDbDto[]> {
    return this.repository.findTodayGrid(this.resolveFactUnit(query));
  }

  /** 실시간 작업 카드 그리드 (raw PROC_* row — 구버전 /api/liveAT 동일) */
  async findLiveStatus(query: AtFactUnitQueryDto): Promise<AtGridRowDbDto[]> {
    return this.repository.findLiveStatus(this.resolveFactUnit(query));
  }

  /**
   * 금일 작업자 세션 시각 목록 (작업자×세션 단위 raw 매핑).
   * 금일 카드 '시작 ~ 종료' 표기의 단일 출처 — 다일 세션도 개인 작업일지가
   * 일자별로 분해 기록되어 금일 활동만 정확히 반환된다 (실측 2026-07-06).
   */
  async findWorkTimes(
    query: AtFactUnitQueryDto,
  ): Promise<AtWorkTimeRowResponseDto[]> {
    const rows = await this.repository.findWorkTimes(
      this.resolveFactUnit(query),
      toYmd(new Date()),
    );
    return rows.map(mapWorkTimeRow);
  }

  /** 작업로케이션 목록 */
  async findLocations(
    query: AtFactUnitQueryDto,
  ): Promise<AtLocationResponseDto[]> {
    const rows = await this.repository.findLocations(
      this.resolveFactUnit(query),
    );
    return rows.map((row) => ({
      procLocSeq: toNumber(row.ProcLocSeq),
      procLocName: toTrimmed(row.ProcLocName),
    }));
  }

  /**
   * 수량/진행상태 종합 조회.
   * 짧은 TTL 캐시 + in-flight 공유로 10초 폴링 클라이언트 다수여도
   * SP 호출량을 TTL당 1회 파이프라인으로 제한한다.
   */
  async findProcStatus(
    query: AtFactUnitQueryDto,
  ): Promise<AtProcStatusResponseDto> {
    const factUnit = this.resolveFactUnit(query);
    const cached = this.procStatusCache.get(factUnit);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.promise;
    }

    const promise = this.buildProcStatus(factUnit);
    this.procStatusCache.set(factUnit, {
      expiresAt: Date.now() + PROC_STATUS_CACHE_TTL_MS,
      promise,
    });
    promise.catch(() => this.procStatusCache.delete(factUnit));

    return promise;
  }

  /**
   * fossil 목록 조회 (사용자 결정 2026-07-13: 카운트 뱃지 + 토글 목록).
   * proc-status 리빌드의 부산물을 그대로 반환 — TTL 캐시/in-flight를
   * 공유하므로 추가 DB 부하가 없다.
   */
  async findCarryoverFossil(
    query: AtFactUnitQueryDto,
  ): Promise<AtCarryoverFossilPlanDto[]> {
    const factUnit = this.resolveFactUnit(query);
    await this.findProcStatus(query);
    return this.fossilPlansCache.get(factUnit) ?? [];
  }

  /**
   * 플랜 선정 기준 (SP 실측 근거, Phase1+개정 Phase2 2026-07-13):
   * - evdm_SPDPOPDailyWorkProcQuery_AT는 ProdPlanSeq/ProcLocSeq 강제 등치라
   *   플랜×로케이션 단위로만 호출 가능 → 선별한 플랜만 호출한다.
   * - 매칭 = 작업중/공정이상/부분진행/미진행 이거나 금일 시작 플랜
   *   (ProdPlanNo = 'AT' + yyyymmdd + seq 실측 패턴).
   * - 매칭분을 60일 무활동 컷으로 live/fossil 분류 — live만 공정상세 조회,
   *   fossil은 카운트/목록(별도 API)만. 규칙 상세·실측 근거는
   *   at-monitoring.selection.util.ts 참조.
   */
  private async buildProcStatus(
    factUnit: number,
  ): Promise<AtProcStatusResponseDto> {
    const now = new Date();
    const windowEnd = toYmd(now);
    const windowStart = PLAN_SWEEP_START_YMD;
    const cutoffYmd = toYmd(
      new Date(now.getTime() - CARRYOVER_IDLE_CUTOFF_DAYS * 86_400_000),
    );
    const freshStart = toYmd(
      new Date(now.getTime() - (FRESH_WINDOW_DAYS - 1) * 86_400_000),
    );

    const [locationRows, activityRows, stdMinRows] = await Promise.all([
      this.repository.findLocations(factUnit),
      this.repository.findLastActivityByPlan(factUnit),
      this.repository.findStdWorkMinutes(),
    ]);
    const locations: AtLocationResponseDto[] = locationRows.map((row) => ({
      procLocSeq: toNumber(row.ProcLocSeq),
      procLocName: toTrimmed(row.ProcLocName),
    }));
    // v2 표준 대비 배수 원천: (procTypeSeq:procSeq) → 표준공수(분)
    const stdMinutesByProc = new Map<string, number>();
    for (const row of stdMinRows) {
      const min = toNumber(row.StdMinutes);
      if (min > 0) {
        stdMinutesByProc.set(
          `${toNumber(row.ProcTypeSeq)}:${toNumber(row.ProcSeq)}`,
          min,
        );
      }
    }
    const lastActivityByPlanSeq = new Map<number, string>();
    for (const row of activityRows) {
      const ymd = toTrimmed(row.LastActivityDate);
      if (/^\d{8}$/.test(ymd)) {
        lastActivityByPlanSeq.set(toNumber(row.ProdPlanSeq), ymd);
      }
    }

    // 배치 계획 조회 (2026-07-15 성능): 기존 로케이션당 SP 1회(FU4 실측 21s —
    // 원본 SP의 카테시안 결함이 원인, 레포 SQL 주석 참조)를 셋기반 1왕복으로
    // 대체(FU4 1.1s). 로케이션별 배열 형태·정렬은 그대로 유지해 캡 선정 불변.
    const planRows = await this.repository.findPlansBatch(
      factUnit,
      windowStart,
      windowEnd,
      locations.map((location) => location.procLocSeq),
    );
    const planRowsByLoc = new Map<number, AtPlanRowResponseDto[]>();
    for (const row of planRows) {
      const plan = mapPlanRow(row);
      const list = planRowsByLoc.get(plan.procLocSeq);
      if (list) list.push(plan);
      else planRowsByLoc.set(plan.procLocSeq, [plan]);
    }
    const plansPerLocation = locations.map(
      (location) => planRowsByLoc.get(location.procLocSeq) ?? [],
    );

    const todayPrefix = `AT${windowEnd}`;
    const fossilRows: AtPlanRowResponseDto[] = [];
    const activePlans = plansPerLocation.flatMap((planRows, index) => {
      const matched = matchPlansForProcStatus(planRows, todayPrefix);
      const { live, fossil } = classifyCarryover(
        matched,
        freshStart,
        cutoffYmd,
        lastActivityByPlanSeq,
      );
      fossilRows.push(...fossil);
      const { selected, overflow } = applyPlanCap(live);
      if (overflow > 0) {
        this.logger.warn(
          {
            event: 'svc.at_proc_status.capped',
            procLocSeq: locations[index].procLocSeq,
            selectedCount: selected.length,
            overflow,
            cap: MAX_PLANS_PER_LOCATION,
          },
          'plans capped',
        );
      }
      return selected;
    });

    const fossilPlans = this.aggregateFossilPlans(
      fossilRows,
      lastActivityByPlanSeq,
      now,
    );
    this.fossilPlansCache.set(factUnit, fossilPlans);

    const carryover: AtCarryoverSummaryDto = {
      freshWindowDays: FRESH_WINDOW_DAYS,
      idleCutoffDays: CARRYOVER_IDLE_CUTOFF_DAYS,
      cutoffYmd,
      carryoverLivePlanCount: new Set(
        activePlans
          .filter((plan) => {
            const planDate = plan.prodPlanNo.slice(2, 10);
            return /^\d{8}$/.test(planDate) && planDate < freshStart;
          })
          .map((plan) => plan.prodPlanSeq),
      ).size,
      fossilPlanCount: fossilPlans.length,
      fossilRowCount: fossilRows.length,
    };

    // 배치 공정행 조회 (2026-07-15 성능): 기존 per-plan 팬아웃(플랜당 SP 1회,
    // SP가 매번 factunit 전량 #temp 재빌드 → O(N²), 실측 FU3 59s/FU4 12s)을
    // 단일 셋기반 배치 1왕복으로 대체(실측 0.7~1.4s, 등가 숫자 multiset 실증).
    // 이로써 fresh/archive 2계층 캐시가 불필요 — live 전량을 매 리빌드 1회 조회.
    const procRows = await this.repository.findProcRowsBatch(
      factUnit,
      activePlans.map((plan) => ({
        procLocSeq: plan.procLocSeq,
        prodPlanSeq: plan.prodPlanSeq,
      })),
    );
    const procs = procRows.map(mapProcRow);

    // 납기 지연 리스크 (규칙 v1 판정 + v2 표현: 로트수량 가중·표준 대비 배수)
    const riskByPlan = buildDeliveryRiskByPlan(activePlans, procs, windowEnd, {
      lotQtyByPlanSeq: new Map(
        activePlans.map((p) => [p.prodPlanSeq, p.plannedQty]),
      ),
      stdMinutesByProc,
    });
    const plansWithRisk = activePlans.map((plan) => ({
      ...plan,
      deliveryRisk: riskByPlan.get(
        deliveryPlanKey(plan.prodPlanSeq, plan.procLocSeq),
      ),
    }));
    const delivery = {
      baselineDays: { ...DELIVERY_BASELINE_DAYS },
      thresholdDays: DELIVERY_THRESHOLD_DAYS,
      riskCounts: summarizeDeliveryRisk([...riskByPlan.values()]),
    };

    this.logger.debug(
      {
        event: 'svc.at_proc_status.built',
        factUnit,
        locationCount: locations.length,
        activePlanCount: activePlans.length,
        carryoverLivePlanCount: carryover.carryoverLivePlanCount,
        fossilPlanCount: carryover.fossilPlanCount,
        procRowCount: procs.length,
        deliveryRiskCounts: delivery.riskCounts,
      },
      'proc status built',
    );

    return {
      generatedAt: now.toISOString(),
      windowStart,
      windowEnd,
      locations,
      plans: plansWithRisk,
      procs,
      carryover,
      delivery,
    };
  }

  /**
   * fossil plan×loc 행 → distinct 플랜 집계 (토글 목록용).
   * 상태는 우선순위 대표, 무활동 경과일 오름차순(살아있음에 가까운 순) 정렬.
   */
  private aggregateFossilPlans(
    fossilRows: AtPlanRowResponseDto[],
    lastActivityByPlanSeq: ReadonlyMap<number, string>,
    now: Date,
  ): AtCarryoverFossilPlanDto[] {
    const byPlan = new Map<
      number,
      { row: AtPlanRowResponseDto; locs: number[]; statuses: Set<string> }
    >();
    for (const row of fossilRows) {
      const entry = byPlan.get(row.prodPlanSeq);
      if (entry) {
        entry.locs.push(row.procLocSeq);
        entry.statuses.add(row.workStatusName);
      } else {
        byPlan.set(row.prodPlanSeq, {
          row,
          locs: [row.procLocSeq],
          statuses: new Set([row.workStatusName]),
        });
      }
    }

    const plans = [...byPlan.values()].map(({ row, locs, statuses }) => {
      const planDateRaw = row.prodPlanNo.slice(2, 10);
      const planDate = /^\d{8}$/.test(planDateRaw) ? planDateRaw : null;
      const lastActivityDate =
        lastActivityByPlanSeq.get(row.prodPlanSeq) ?? null;
      const refYmd =
        lastActivityDate && (!planDate || lastActivityDate > planDate)
          ? lastActivityDate
          : (planDate ?? '');
      return {
        prodPlanSeq: row.prodPlanSeq,
        prodPlanNo: row.prodPlanNo,
        planDate,
        modelName: row.modelName,
        serialNo: row.serialNo,
        plannedQty: row.plannedQty,
        workStatusName:
          FOSSIL_STATUS_PRIORITY.find((status) => statuses.has(status)) ??
          (statuses.values().next().value as string | undefined) ??
          '미진행',
        lastActivityDate,
        idleDays: daysBetweenYmd(refYmd, now),
        procLocSeqs: locs,
      };
    });

    return plans.sort((a, b) => a.idleDays - b.idleDays);
  }
}
