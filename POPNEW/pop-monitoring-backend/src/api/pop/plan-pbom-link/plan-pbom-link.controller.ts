import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { PopSessionGuard } from '../../../common/auth/pop-session.guard';
import { PlanPbomLinkService } from './plan-pbom-link.service';
import type { SaveBody } from './plan-pbom-link.service';

/**
 * 화면8(2003625) — GET 조회 4엔드포인트 + POST /save(Check→Save 2스텝).
 */
@Controller('/api/pop/base/plan-pbom-link')
export class PlanPbomLinkController {
  constructor(private readonly service: PlanPbomLinkService) {}

  @Get('/list')
  list(@Query('templateSeq') templateSeq = '0', @Query('bizUnit') bizUnit = '0') {
    return this.service.list(Number(templateSeq), Number(bizUnit));
  }
  @Get('/proc-types')
  procTypes(@Query('templateSeq') templateSeq = '0') {
    return this.service.procTypes(Number(templateSeq));
  }
  @Get('/items')
  items(@Query('templateSeq') templateSeq = '0', @Query('popProcTypeSeq') popProcTypeSeq = '0') {
    return this.service.items(Number(templateSeq), Number(popProcTypeSeq));
  }
  @Get('/lookups')
  lookups() { return this.service.lookups(); }

  @Post('/save')
  @UseGuards(PopSessionGuard)
  save(@Body() body: SaveBody) { return this.service.save(body); }
}
