import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { AtMonitoringService } from '../../at/assembly/monitoring/at-monitoring.service';
import { AtMonitoringRepository } from '../../at/assembly/monitoring/at-monitoring.repository';
import { resolveDivision } from './division.util';
import { buildWaitingCards } from './waiting.util';
import { MonitorWaitingResponseDto } from './dto/monitor-waiting.response.dto';

/**
 * 활동맵 SELECT TTL — proc-status 캐시(15s)와 동조. 화면은 수동 조회지만
 * 다중 클라이언트/연타로부터 운영 DB를 보호한다.
 */
const ACTIVITY_CACHE_TTL_MS = 15_000;

type ActivityCacheEntry = {
  expiresAt: number;
  promise: Promise<ReadonlyMap<number, string>>;
};

const toYmd = (date: Date): string => {
  const y = String(date.getFullYear()).padStart(4, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
};

/**
 * 공정별 작업대기 조회 — AT proc-status 파이프라인(FactUnit 파라미터화 SP +
 * 60일 fossil 컷)을 그대로 재사용해 사업부(2/3/4) 공용 대기 카드를 만든다.
 * AT 모듈 코드는 무변경(exports만) — 기존 계약 불변.
 */
@Injectable()
export class MonitorWaitingService {
  private readonly activityCache = new Map<number, ActivityCacheEntry>();

  constructor(
    private readonly atService: AtMonitoringService,
    private readonly atRepository: AtMonitoringRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(MonitorWaitingService.name);
  }

  async findWaiting(factUnit: number): Promise<MonitorWaitingResponseDto> {
    const [status, activityByPlan] = await Promise.all([
      this.atService.findProcStatus({ factUnit }),
      this.getActivityMap(factUnit),
    ]);

    const cards = buildWaitingCards(
      status.procs,
      status.plans,
      activityByPlan,
      toYmd(new Date()),
    );
    const locations = status.locations.map((loc) => ({
      procLocSeq: loc.procLocSeq,
      procLocName: loc.procLocName,
      division: resolveDivision(loc.procLocName),
    }));

    this.logger.debug(
      {
        event: 'svc.monitor_waiting.built',
        factUnit,
        locationCount: locations.length,
        cardCount: cards.length,
      },
      'waiting built',
    );

    return {
      factUnit,
      generatedAt: status.generatedAt,
      locations,
      cards,
      carryover: status.carryover ?? null,
    };
  }

  /** 플랜별 최종 작업활동일 맵 — TTL 캐시 + in-flight 공유 (factUnit별) */
  private getActivityMap(
    factUnit: number,
  ): Promise<ReadonlyMap<number, string>> {
    const cached = this.activityCache.get(factUnit);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.promise;
    }
    const promise = this.atRepository
      .findLastActivityByPlan(factUnit)
      .then((rows) => {
        const map = new Map<number, string>();
        for (const row of rows) {
          const ymd = String(row.LastActivityDate ?? '').trim();
          if (/^\d{8}$/.test(ymd)) map.set(Number(row.ProdPlanSeq), ymd);
        }
        return map as ReadonlyMap<number, string>;
      });
    this.activityCache.set(factUnit, {
      expiresAt: Date.now() + ACTIVITY_CACHE_TTL_MS,
      promise,
    });
    promise.catch(() => this.activityCache.delete(factUnit));
    return promise;
  }
}
