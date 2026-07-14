import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { HedWipService, BuKey } from './wip.service';

// ⚠ raw 반환만. 전역 ResponseInterceptor가 { success, data, meta }로 래핑.
@Controller('/api/hed/wip')
export class HedWipController {
  constructor(private readonly service: HedWipService) {}

  @Get()
  wip(@Query('bu') bu?: string) {
    const buNorm = (bu ?? '').toLowerCase();
    if (buNorm !== 'fe' && buNorm !== 'cp' && buNorm !== 'at') {
      throw new BadRequestException('bu must be fe, cp or at');
    }
    return this.service.getWip(buNorm as BuKey);
  }
}
