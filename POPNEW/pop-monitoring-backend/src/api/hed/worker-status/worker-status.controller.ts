import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { HedWorkerStatusService, BuKey } from './worker-status.service';
import { daysBetween, isValidYmd } from './worker-status.mapper';

const MAX_SPAN_DAYS = 92;

// ⚠ raw 반환만. 전역 ResponseInterceptor가 { success, data, meta }로 래핑.
@Controller('/api/hed/worker-status')
export class HedWorkerStatusController {
  constructor(private readonly service: HedWorkerStatusService) {}

  @Get()
  workerStatus(
    @Query('bu')
    bu?: string,
    @Query('from')
    from?: string,
    @Query('to')
    to?: string,
  ) {
    const buNorm = (bu ?? '').toLowerCase();
    if (buNorm !== 'fe' && buNorm !== 'cp' && buNorm !== 'at') {
      throw new BadRequestException('bu must be fe, cp or at');
    }
    if (!from || !isValidYmd(from))
      throw new BadRequestException('from must be YYYYMMDD');
    if (!to || !isValidYmd(to))
      throw new BadRequestException('to must be YYYYMMDD');
    const span = daysBetween(from, to);
    if (span < 0) throw new BadRequestException('from must be <= to');
    if (span > MAX_SPAN_DAYS) {
      throw new BadRequestException(`period must be <= ${MAX_SPAN_DAYS} days`);
    }
    return this.service.getWorkerStatus(buNorm as BuKey, from, to);
  }
}
