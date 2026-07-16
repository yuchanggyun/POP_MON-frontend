import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { PopInRateQtyCacheService } from './in-rate-qty.cache.service';

/** 기본 사업장(특장) — 이 페이지의 주 사용처. as-of/타 사업장은 첫 접근 시 계산. */
const WARM_FACT_UNIT = 3;
/** TTL(30분) 만료 전 갱신 → 사용자 접근은 항상 warm */
const WARM_INTERVAL_MS = 25 * 60 * 1000;
/** 부팅 블록 방지 지연 */
const WARM_BOOT_DELAY_MS = 5_000;

/**
 * in-rate delays/quantities 캐시를 주기 예열한다(콜드 60~90초 대기 제거).
 * refresh=true → cache.service 의 single-flight startCompute 재사용
 * (quantities+delays 동반 갱신, 같은 캐시 슬롯). 의존성(@nestjs/schedule) 없이 setInterval.
 */
@Injectable()
export class PopInRateQtyWarmer implements OnModuleInit, OnModuleDestroy {
  private timer: ReturnType<typeof setInterval> | null = null;
  private bootTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly cache: PopInRateQtyCacheService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PopInRateQtyWarmer.name);
  }

  onModuleInit(): void {
    this.bootTimer = setTimeout(() => this.warm(), WARM_BOOT_DELAY_MS);
    this.timer = setInterval(() => this.warm(), WARM_INTERVAL_MS);
  }

  onModuleDestroy(): void {
    // 부팅 지연 타이머가 5초 내 종료 시 닫히는 풀에 질의하지 않도록 함께 정리
    if (this.bootTimer) {
      clearTimeout(this.bootTimer);
      this.bootTimer = null;
    }
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private warm(): void {
    this.logger.info(
      { event: 'svc.pop_in_rate_qty.warm', factUnit: WARM_FACT_UNIT },
      'warming in-rate delays cache',
    );
    // fire-and-forget: 캐시 서비스가 백그라운드 계산·에러 로깅 담당
    this.cache.getDelays(WARM_FACT_UNIT, true, null);
  }
}
