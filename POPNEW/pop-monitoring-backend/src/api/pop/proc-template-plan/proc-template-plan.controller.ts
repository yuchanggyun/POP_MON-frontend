import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ProcTemplatePlanService } from './proc-template-plan.service';
import type { SaveBody } from './proc-template-plan.service';

// 컨트롤러 raw 반환. 전역 ResponseInterceptor가 {success,data,meta} 래핑.
@Controller('/api/pop/base/proc-template-plan')
export class ProcTemplatePlanController {
  constructor(private readonly service: ProcTemplatePlanService) {}

  @Get('/candidates')
  candidates(
    @Query('factUnit') factUnit = '',
    @Query('srtDate') srtDate = '',
    @Query('endDate') endDate = '',
    @Query('prodPlanNo') prodPlanNo = '',
    @Query('modelSeq') modelSeq = '0',
    @Query('itemClassSeq') itemClassSeq = '0',
    @Query('templateSeq') templateSeq = '0',
  ) {
    return this.service.candidates({
      factUnit, srtDate, endDate, prodPlanNo,
      modelSeq: Number(modelSeq), itemClassSeq: Number(itemClassSeq), templateSeq: Number(templateSeq),
    });
  }

  @Get('/schedule')
  schedule(@Query('templateSeq') templateSeq = '0') {
    return this.service.schedule(Number(templateSeq));
  }

  @Get('/actual')
  actual(@Query('popProcSeq') popProcSeq = '0') {
    return this.service.actual(Number(popProcSeq));
  }

  @Get('/lookups')
  lookups() {
    return this.service.lookups();
  }

  @Post('/save')
  save(@Body() body: SaveBody) {
    return this.service.save(body);
  }
}
