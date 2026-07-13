import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { AtMonitoringRepository } from './at-monitoring.repository';
import { AtFactUnitQueryDto } from './dto/request';
import {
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
  partitionPlansByFreshness,
  selectPlansForProcStatus,
} from './at-monitoring.selection.util';

/** AT 브레이커 라인 공장단위 (실측: FactUnit=4) */
const DEFAULT_FACT_UNIT = 4;
/**
 * 플랜 조회 윈도우 (금일 포함 과거 일수).
 * 14 → 60 확장 (사용자 결정 2026-07-13: 이월 미완료 전부 표시).
 */
const PLAN_WINDOW_DAYS = 60;
/** 매 리빌드마다 공정상세를 새로 조회하는 신선윈도우 (금일 포함 과거 일수) */
const FRESH_WINDOW_DAYS = 14;
/**
 * proc-status 서버 캐시 TTL (ms) — 다중 클라이언트 SP 폭주 방지.
 * 15s = 뷰 로테이션 주기 정렬 (60일 윈도우 전환 시 8s에서 상향).
 */
const PROC_STATUS_CACHE_TTL_MS = 15_000;
/**
 * 이월(archive) 플랜 공정상세 캐시 TTL (ms).
 * 이월분은 4~10주 전 종료처리 누락 기록이라 사실상 불변 (실측 2026-07-13,
 * 전체 리빌드 12.9s 실측 → 이월 ~196건을 매 리빌드마다 재조회하면
 * 운영 DB에 상시 부하). 재작업 시작(작업중 전환)은 플랜 조회(매 리빌드)가
 * 감지해 fresh 계층으로 즉시 승격되므로 상세 지연은 대기 상태에만 국한된다.
 */
const ARCHIVE_PROC_TTL_MS = 600_000;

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
  procTypeProcNo: row.ProcTypeProcNo == null ? null : toTrimmed(row.ProcTypeProcNo),
  procTypeSeq: row.ProcTypeSeq == null ? null : toNumber(row.ProcTypeSeq),
  procTypeName: toTrimmed(row.ProcTypeName),
  procSeq: row.ProcSeq == null ? null : toNumber(row.ProcSeq),
  procName: toTrimmed(row.ProcName),
  workStatusName: toTrimmed(row.WorkStatusName) || '미진행',
  procError: toTrimmed(row.ProcErrorYN) !== '',
  workingStDate: row.WorkingSTDate == null ? null : toTrimmed(row.WorkingSTDate),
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

type ArchiveProcCacheEntry = {
  expiresAt: number;
  rows: AtProcRowDbDto[];
};

@Injectable()
export class AtMonitoringService {
  private readonly procStatusCache = new Map<number, ProcStatusCacheEntry>();
  private readonly archiveProcCache = new Map<string, ArchiveProcCacheEntry>();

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
   * 플랜 선정 기준 (SP 실측 근거, Phase1 2026-07-13):
   * - evdm_SPDPOPDailyWorkProcQuery_AT는 ProdPlanSeq/ProcLocSeq 강제 등치라
   *   플랜×로케이션 단위로만 호출 가능 → 선별한 플랜만 호출한다.
   * - 선별 = 작업중/공정이상/부분진행/미진행 이거나 금일 시작 플랜
   *   (ProdPlanNo = 'AT' + yyyymmdd + seq 실측 패턴).
   *   규칙 상세·실측 근거는 at-monitoring.selection.util.ts 참조.
   */
  private async buildProcStatus(
    factUnit: number,
  ): Promise<AtProcStatusResponseDto> {
    const now = new Date();
    const windowEnd = toYmd(now);
    const windowStart = toYmd(
      new Date(now.getTime() - (PLAN_WINDOW_DAYS - 1) * 86_400_000),
    );

    const locationRows = await this.repository.findLocations(factUnit);
    const locations: AtLocationResponseDto[] = locationRows.map((row) => ({
      procLocSeq: toNumber(row.ProcLocSeq),
      procLocName: toTrimmed(row.ProcLocName),
    }));

    const plansPerLocation = await Promise.all(
      locations.map(async (location) => {
        const rows = await this.repository.findPlans(
          factUnit,
          location.procLocSeq,
          windowStart,
          windowEnd,
        );
        return rows.map(mapPlanRow);
      }),
    );

    const todayPrefix = `AT${windowEnd}`;
    const activePlans = plansPerLocation.flatMap((planRows, index) => {
      const { selected, overflow } = selectPlansForProcStatus(
        planRows,
        todayPrefix,
      );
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

    const freshStart = toYmd(
      new Date(now.getTime() - (FRESH_WINDOW_DAYS - 1) * 86_400_000),
    );
    const { fresh, archive } = partitionPlansByFreshness(
      activePlans,
      freshStart,
    );
    this.pruneArchiveProcCache();

    const procRowsNested = await Promise.all([
      ...fresh.map((plan) =>
        this.repository.findProcRows(
          factUnit,
          plan.procLocSeq,
          plan.prodPlanSeq,
        ),
      ),
      ...archive.map((plan) => this.findArchiveProcRows(factUnit, plan)),
    ]);
    const procs = procRowsNested.flat().map(mapProcRow);

    this.logger.debug(
      {
        event: 'svc.at_proc_status.built',
        factUnit,
        locationCount: locations.length,
        activePlanCount: activePlans.length,
        freshPlanCount: fresh.length,
        archivePlanCount: archive.length,
        procRowCount: procs.length,
      },
      'proc status built',
    );

    return {
      generatedAt: now.toISOString(),
      windowStart,
      windowEnd,
      locations,
      plans: activePlans,
      procs,
    };
  }

  /** 이월 플랜 공정상세 — 장TTL 캐시 히트 시 SP 호출 생략 */
  private async findArchiveProcRows(
    factUnit: number,
    plan: AtPlanRowResponseDto,
  ): Promise<AtProcRowDbDto[]> {
    const key = `${factUnit}:${plan.procLocSeq}:${plan.prodPlanSeq}`;
    const hit = this.archiveProcCache.get(key);
    if (hit && hit.expiresAt > Date.now()) {
      return hit.rows;
    }
    const rows = await this.repository.findProcRows(
      factUnit,
      plan.procLocSeq,
      plan.prodPlanSeq,
    );
    this.archiveProcCache.set(key, {
      expiresAt: Date.now() + ARCHIVE_PROC_TTL_MS,
      rows,
    });
    return rows;
  }

  /** 만료된 이월 캐시 정리 (완료 전환 등으로 더는 조회되지 않는 키 회수) */
  private pruneArchiveProcCache(): void {
    const cutoff = Date.now();
    for (const [key, entry] of this.archiveProcCache) {
      if (entry.expiresAt <= cutoff) {
        this.archiveProcCache.delete(key);
      }
    }
  }
}
