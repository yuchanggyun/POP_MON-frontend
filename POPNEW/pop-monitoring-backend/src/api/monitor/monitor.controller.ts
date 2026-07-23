import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { MonitorRepository } from './monitor.repository';

function range(from?: string, to?: string): { from: string; to: string } {
  const parse = (s: string | undefined, fallbackMs: number): Date => {
    if (s) { const d = new Date(s); if (!Number.isNaN(d.getTime())) return d; }
    return new Date(fallbackMs);
  };
  const toDate = parse(to, Date.now());
  const fromDate = parse(from, toDate.getTime() - 24 * 60 * 60 * 1000);
  return { from: fromDate.toISOString(), to: toDate.toISOString() };
}
function toLimit(limit: string | undefined): number {
  const n = Number(limit);
  return Number.isFinite(n) && n > 0 ? n : 100;
}

@ApiTags('Web Monitor')
@Controller('/api/monitor')
export class MonitorController {
  constructor(private readonly repo: MonitorRepository) {}

  @Get('/summary')
  summary(@Query('from') from?: string, @Query('to') to?: string) {
    const r = range(from, to); return this.repo.summary(r.from, r.to);
  }
  @Get('/by-route')
  byRoute(@Query('from') from?: string, @Query('to') to?: string, @Query('limit') limit?: string) {
    const r = range(from, to); return this.repo.byRoute(r.from, r.to, toLimit(limit));
  }
  @Get('/errors')
  errors(@Query('from') from?: string, @Query('to') to?: string, @Query('limit') limit?: string) {
    const r = range(from, to); return this.repo.errors(r.from, r.to, toLimit(limit));
  }
  @Get('/timeseries')
  timeseries(@Query('from') from?: string, @Query('to') to?: string, @Query('bucket') bucket?: string) {
    const r = range(from, to); return this.repo.timeseries(r.from, r.to, bucket === 'day' ? 'day' : 'hour');
  }
}
