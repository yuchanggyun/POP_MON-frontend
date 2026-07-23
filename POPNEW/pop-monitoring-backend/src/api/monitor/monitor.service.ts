import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { MonitorRepository } from './monitor.repository';
import { MonitorEvent } from './monitor.types';

const FLUSH_THRESHOLD = 50;
const FLUSH_INTERVAL_MS = 5000;
const MAX_BUFFER = 5000; // 폭주 방지 상한(초과분 드롭)

@Injectable()
export class MonitorService implements OnModuleDestroy {
  private buffer: MonitorEvent[] = [];
  private timer: NodeJS.Timeout | null = null;
  private flushing = false;

  constructor(private readonly repo: MonitorRepository) {
    this.timer = setInterval(() => { void this.flush(); }, FLUSH_INTERVAL_MS);
    if (this.timer.unref) this.timer.unref();
  }

  /** 동기·비throw. 버퍼에 push만, 절대 요청 경로를 막지 않는다. */
  record(event: MonitorEvent): void {
    try {
      if (this.buffer.length >= MAX_BUFFER) return; // 드롭(모니터링이 메모리를 먹지 않게)
      this.buffer.push(event);
      if (this.buffer.length >= FLUSH_THRESHOLD) void this.flush();
    } catch {
      /* 무시 — 로깅은 요청을 절대 깨지 않는다 */
    }
  }

  private async flush(): Promise<void> {
    if (this.flushing || this.buffer.length === 0) return;
    this.flushing = true;
    const batch = this.buffer.splice(0, this.buffer.length);
    try {
      await this.repo.insertBatch(batch);
    } catch {
      /* 유실 허용 — 모니터링 쓰기 실패가 서비스에 영향 없어야 함 */
    } finally {
      this.flushing = false;
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    await this.flush();
  }
}
