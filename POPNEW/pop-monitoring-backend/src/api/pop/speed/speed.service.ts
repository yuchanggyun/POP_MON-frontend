import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import {
  SpeedFactUnitQueryDto,
  SpeedProcessDetailQueryDto,
  SpeedRangeQueryDto,
} from './dto/request';
import { SpeedRepository } from './speed.repository';
import {
  BottleneckRow,
  CompletedLotRow,
  CycleTimeRow,
  DistributionRow,
  WaitingDetailRow,
  WeeklyTrendRow,
} from './speed.map.util';

/** 구화면 기본 사업장 CP=2 */
const DEFAULT_FACT_UNIT = 2;
const DEFAULT_DAYS = 30;
/** 엔드포인트×파라미터 키 60s TTL + in-flight 공유 (at-monitoring procStatusCache 관용구 축소판) */
const CACHE_TTL_MS = 60_000;

type CacheEntry = { expiresAt: number; promise: Promise<unknown> };

export interface ProcessDetailResult {
  waitingList: WaitingDetailRow[];
  distribution: DistributionRow[];
}

@Injectable()
export class SpeedService {
  private readonly cache = new Map<string, CacheEntry>();

  constructor(
    private readonly repository: SpeedRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(SpeedService.name);
  }

  private cached<T>(key: string, build: () => Promise<T>): Promise<T> {
    const hit = this.cache.get(key);
    if (hit && hit.expiresAt > Date.now()) {
      return hit.promise as Promise<T>;
    }
    const promise = build();
    this.cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, promise });
    promise.catch(() => this.cache.delete(key));
    return promise;
  }

  fetchCycleTimes(query: SpeedRangeQueryDto): Promise<CycleTimeRow[]> {
    const factUnit = query.factUnit ?? DEFAULT_FACT_UNIT;
    const days = query.days ?? DEFAULT_DAYS;
    return this.cached(`cycle:${factUnit}:${days}`, () =>
      this.repository.findCycleTimes(factUnit, days),
    );
  }

  fetchBottlenecks(query: SpeedRangeQueryDto): Promise<BottleneckRow[]> {
    const factUnit = query.factUnit ?? DEFAULT_FACT_UNIT;
    const days = query.days ?? DEFAULT_DAYS;
    return this.cached(`bottleneck:${factUnit}:${days}`, () =>
      this.repository.findBottlenecks(factUnit, days),
    );
  }

  fetchWeeklyTrend(query: SpeedFactUnitQueryDto): Promise<WeeklyTrendRow[]> {
    const factUnit = query.factUnit ?? DEFAULT_FACT_UNIT;
    return this.cached(`trend:${factUnit}`, () =>
      this.repository.findWeeklyTrend(factUnit),
    );
  }

  fetchProcessDetail(
    query: SpeedProcessDetailQueryDto,
  ): Promise<ProcessDetailResult> {
    const factUnit = query.factUnit ?? DEFAULT_FACT_UNIT;
    return this.cached(`detail:${factUnit}:${query.procTypeSeq}`, () =>
      this.repository.findProcessDetail(factUnit, query.procTypeSeq),
    );
  }

  /** 완성 로트 (전공정완료 기반) + 카운트 — 완성확인 미운영 라인 대체지표 */
  async fetchCompletedLots(
    query: SpeedRangeQueryDto,
  ): Promise<{ total: number; lots: CompletedLotRow[] }> {
    const factUnit = query.factUnit ?? DEFAULT_FACT_UNIT;
    const days = query.days ?? DEFAULT_DAYS;
    const lots = await this.cached(`completed:${factUnit}:${days}`, () =>
      this.repository.findCompletedLots(factUnit, days),
    );
    return { total: lots.length, lots };
  }
}
