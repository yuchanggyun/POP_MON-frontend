import { Controller, Get, Query } from '@nestjs/common';
import { PlanPbomLinkService } from './plan-pbom-link.service';

/**
 * 화면8(2003625) — Task 2: GET 조회 4엔드포인트만. @Post('/save')는 Task 3.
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
}
