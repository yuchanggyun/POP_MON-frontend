import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { HedDashboardService, BuKey } from './dashboard.service';
import { HedAtDashboardService } from './dashboard-at.service';

// ⚠ raw 반환만. 전역 ResponseInterceptor가 { success, data, meta }로 래핑.
@Controller('/api/hed/dashboard')
export class HedDashboardController {
  constructor(
    private readonly service: HedDashboardService,
    private readonly atService: HedAtDashboardService,
  ) {}

  // AT사업부(로트 기준) — 구체 경로가 @Get()보다 먼저 매칭되도록 상단 배치
  @Get('at')
  atDashboard(@Query('year') year?: string) {
    return this.atService.getAtDashboard(parseYear(year));
  }

  @Get()
  dashboard(@Query('bu') bu?: string, @Query('year') year?: string) {
    const buNorm = (bu ?? '').toLowerCase();
    if (buNorm !== 'fe' && buNorm !== 'cp') {
      throw new BadRequestException('bu must be fe or cp');
    }
    return this.service.getDashboard(buNorm as BuKey, parseYear(year));
  }
}

function parseYear(year?: string): number {
  const y = year ? Number(year) : new Date().getFullYear();
  if (!Number.isInteger(y) || y < 2020 || y > 2100) {
    throw new BadRequestException('invalid year');
  }
  return y;
}
