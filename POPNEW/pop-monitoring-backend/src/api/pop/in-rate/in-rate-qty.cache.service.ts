import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { PopInRateQtyRepository } from './in-rate-qty.repository';
import {
  PopInRateDelayRowDto,
  PopInRateDelaysResponseDto,
  PopInRateQtyRowDto,
  PopInRateQuantitiesResponseDto,
} from './dto/response';
import { isRoundingDustRow, mapDelayRow } from './in-rate-delay.map.util';

const TTL_MS = 30 * 60 * 1000; // 계산 60~90초 소요 — 30분 캐시 + 요청 시 백그라운드 재계산

type CacheEntry = {
  status: 'ready' | 'computing' | 'error';
  computedAt: string | null;
  rows: PopInRateQtyRowDto[];
  delays: PopInRateDelayRowDto[];
  error: string | null;
};

/**
 * (FactUnit, asOf)별 수량 캐시 + single-flight 백그라운드 계산.
 * 첫 요청은 status=computing 으로 즉시 응답하고 프론트가 폴링한다.
 * asOf 는 null(현재/최신) 또는 'YYYYMMDD' 기준일. 각각 독립 캐시 슬롯.
 */
@Injectable()
export class PopInRateQtyCacheService {
  private readonly cache = new Map<string, CacheEntry>();
  private readonly inFlight = new Set<string>();

  constructor(
    private readonly repository: PopInRateQtyRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PopInRateQtyCacheService.name);
  }

  getQuantities(
    factUnit: number,
    refresh: boolean,
    asOf: string | null = null,
  ): PopInRateQuantitiesResponseDto {
    const key = this.key(factUnit, asOf);
    const entry = this.cache.get(key);
    const stale =
      !entry ||
      entry.status === 'error' ||
      (entry.computedAt !== null &&
        Date.now() - Date.parse(entry.computedAt) > TTL_MS);

    if ((refresh || stale) && !this.inFlight.has(key)) {
      this.startCompute(key, factUnit, asOf, entry);
    }

    const current = this.cache.get(key);
    if (!current) {
      return { status: 'computing', computedAt: null, asOf, rows: [] };
    }
    return {
      status: current.status,
      computedAt: current.computedAt,
      asOf,
      rows: current.rows,
    };
  }

  /** 자재 입고지연 — quantities 와 같은 계산·캐시 슬롯의 RS2 를 반환한다 */
  getDelays(
    factUnit: number,
    refresh: boolean,
    asOf: string | null = null,
  ): PopInRateDelaysResponseDto {
    const key = this.key(factUnit, asOf);
    const entry = this.cache.get(key);
    const stale =
      !entry ||
      entry.status === 'error' ||
      (entry.computedAt !== null &&
        Date.now() - Date.parse(entry.computedAt) > TTL_MS);

    if ((refresh || stale) && !this.inFlight.has(key)) {
      this.startCompute(key, factUnit, asOf, entry);
    }

    const current = this.cache.get(key);
    if (!current) {
      return { status: 'computing', computedAt: null, asOf, rows: [] };
    }
    return {
      status: current.status,
      computedAt: current.computedAt,
      asOf,
      rows: current.delays,
    };
  }

  private key(factUnit: number, asOf: string | null): string {
    return `${factUnit}|${asOf ?? 'now'}`;
  }

  private startCompute(
    key: string,
    factUnit: number,
    asOf: string | null,
    prev: CacheEntry | undefined,
  ): void {
    this.inFlight.add(key);
    this.cache.set(key, {
      status: 'computing',
      computedAt: prev?.computedAt ?? null,
      rows: prev?.rows ?? [],
      delays: prev?.delays ?? [],
      error: null,
    });

    void this.repository
      .computeQuantities(factUnit, asOf)
      .then((result) => {
        const rows = result.flows.map((r) => ({
          modelSeq: Number(r.ModelSeq),
          serialNo: String(r.SerialNo ?? '').trim(),
          procTypeName: String(r.ProcTypeName ?? '').trim(),
          needQty: Math.round(Number(r.NeedQty ?? 0)),
          delvQty: Math.round(Number(r.DelvQty ?? 0)),
          delvInQty: Math.round(Number(r.DelvInQty ?? 0)),
          outQty: Math.round(Number(r.OutQty ?? 0)),
        }));
        this.cache.set(key, {
          status: 'ready',
          computedAt: new Date().toISOString(),
          rows,
          delays: result.delays
            .map(mapDelayRow)
            .filter((row) => !isRoundingDustRow(row)),
          error: null,
        });
      })
      .catch((error: Error) => {
        this.logger.error(
          {
            event: 'svc.pop_in_rate_qty.error',
            operation: 'pop_in_rate_qty',
            factUnit,
            asOf,
            error: error.message,
          },
          'quantities compute failed',
        );
        this.cache.set(key, {
          status: 'error',
          computedAt: prev?.computedAt ?? null,
          rows: prev?.rows ?? [],
          delays: prev?.delays ?? [],
          error: error.message,
        });
      })
      .finally(() => {
        this.inFlight.delete(key);
      });
  }
}
