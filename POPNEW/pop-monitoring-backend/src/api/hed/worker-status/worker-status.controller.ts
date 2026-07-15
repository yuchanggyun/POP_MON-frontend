import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { HedWorkerStatusService, BuKey } from './worker-status.service';
import { HedTimeGapService } from './time-gap.service';
import { daysBetween, isValidYmd } from './worker-status.mapper';

const MAX_SPAN_DAYS = 92;

/** 오늘(로컬) YYYYMMDD */
const todayYmd = (): string => {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
};

// ⚠ raw 반환만. 전역 ResponseInterceptor가 { success, data, meta }로 래핑.
@Controller('/api/hed/worker-status')
export class HedWorkerStatusController {
  constructor(
    private readonly service: HedWorkerStatusService,
    private readonly gapService: HedTimeGapService,
  ) {}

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

  /** 시간 누락 현황 — 단일일자 (설계 §6) */
  @Get('time-gap')
  timeGap(
    @Query('bu')
    bu?: string,
    @Query('date')
    date?: string,
  ) {
    const buNorm = (bu ?? '').toLowerCase();
    if (buNorm !== 'fe' && buNorm !== 'cp' && buNorm !== 'at') {
      throw new BadRequestException('bu must be fe, cp or at');
    }
    if (!date || !isValidYmd(date))
      throw new BadRequestException('date must be YYYYMMDD');
    if (date > todayYmd())
      throw new BadRequestException('date must not be in the future');
    return this.gapService.getTimeGap(buNorm as BuKey, date);
  }
}
