import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { MonitorRepository } from './monitor.repository';

function range(from?: string, to?: string): { from: string; to: string } {
  const toDate = to ? new Date(to) : new Date();
  const fromDate = from ? new Date(from) : new Date(toDate.getTime() - 24 * 60 * 60 * 1000);
  return { from: fromDate.toISOString(), to: toDate.toISOString() };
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
    const r = range(from, to); return this.repo.byRoute(r.from, r.to, Number(limit ?? 100));
  }
  @Get('/errors')
  errors(@Query('from') from?: string, @Query('to') to?: string, @Query('limit') limit?: string) {
    const r = range(from, to); return this.repo.errors(r.from, r.to, Number(limit ?? 100));
  }
  @Get('/timeseries')
  timeseries(@Query('from') from?: string, @Query('to') to?: string, @Query('bucket') bucket?: string) {
    const r = range(from, to); return this.repo.timeseries(r.from, r.to, bucket === 'day' ? 'day' : 'hour');
  }
}
