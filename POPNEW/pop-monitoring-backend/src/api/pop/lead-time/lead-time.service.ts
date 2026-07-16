import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { LeadTimeQueryDto } from './dto/request';
import { LeadTimeResponseDto } from './dto/response';
import {
  mapUnitRow,
  summarizeByModel,
  summarizeMonthlyTrend,
} from './lead-time.analysis.util';
import { LeadTimeRepository } from './lead-time.repository';
import {
  resolveCompletionMode,
  completionBasisLabel,
} from './lead-time.completion-mode';

/** 완성확인 데이터가 유일하게 안정 적재되는 사업장 (2026-07-14 실측: CP 143호기) */
const DEFAULT_FACT_UNIT = 2;
const DEFAULT_MONTHS = 12;
/** (factUnit, months) 키 60s TTL + in-flight 공유 (speed 서비스 관용구) */
const CACHE_TTL_MS = 60_000;

type CacheEntry = { expiresAt: number; promise: Promise<LeadTimeResponseDto> };

const toYmd = (date: Date): string => {
  const y = String(date.getFullYear()).padStart(4, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
};

@Injectable()
export class LeadTimeService {
  private readonly cache = new Map<string, CacheEntry>();

  constructor(
    private readonly repository: LeadTimeRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(LeadTimeService.name);
  }

  async fetchAnalysis(query: LeadTimeQueryDto): Promise<LeadTimeResponseDto> {
    const factUnit = query.factUnit ?? DEFAULT_FACT_UNIT;
    const months = query.months ?? DEFAULT_MONTHS;
    const key = `${factUnit}:${months}`;

    const hit = this.cache.get(key);
    if (hit && hit.expiresAt > Date.now()) {
      return hit.promise;
    }
    const promise = this.build(factUnit, months);
    this.cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, promise });
    promise.catch(() => this.cache.delete(key));
    return promise;
  }

  private async build(
    factUnit: number,
    months: number,
  ): Promise<LeadTimeResponseDto> {
    const now = new Date();
    const from = new Date(now.getFullYear(), now.getMonth() - months, now.getDate());
    const fromYmd = toYmd(from);
    const mode = resolveCompletionMode(factUnit);

    const { rows, excludedNegative } = await this.repository.findCompletedUnits(
      factUnit,
      fromYmd,
      mode,
    );
    const units = rows.map(mapUnitRow);

    this.logger.debug(
      {
        event: 'svc.pop_lead_time.built',
        factUnit,
        months,
        mode,
        completedUnits: units.length,
        excludedNegative,
      },
      'lead time built',
    );

    return {
      factUnit,
      months,
      fromYmd,
      completionBasis: mode,
      completionBasisLabel: completionBasisLabel(mode),
      completedUnits: units.length,
      excludedNegative,
      units,
      models: summarizeByModel(units),
      trend: summarizeMonthlyTrend(units),
    };
  }
}
