import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { HedDashboardService, BuKey } from './dashboard.service';

// ⚠ raw 반환만. 전역 ResponseInterceptor가 { success, data, meta }로 래핑.
@Controller('/api/hed/dashboard')
export class HedDashboardController {
  constructor(private readonly service: HedDashboardService) {}

  @Get()
  dashboard(@Query('bu') bu?: string, @Query('year') year?: string) {
    const buNorm = (bu ?? '').toLowerCase();
    if (buNorm !== 'fe' && buNorm !== 'cp') {
      throw new BadRequestException('bu must be fe or cp');
    }
    const y = year ? Number(year) : new Date().getFullYear();
    if (!Number.isInteger(y) || y < 2020 || y > 2100) {
      throw new BadRequestException('invalid year');
    }
    return this.service.getDashboard(buNorm as BuKey, y);
  }
}
