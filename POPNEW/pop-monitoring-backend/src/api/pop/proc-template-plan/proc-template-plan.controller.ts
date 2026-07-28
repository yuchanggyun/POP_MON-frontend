import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { PopSessionGuard } from '../../../common/auth/pop-session.guard';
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

  // 쓰기만 인증(401). 위 @Get 조회는 기존 화면 규약대로 무인증 유지 —
  // 클래스 레벨로 올리면 조회가 전부 죽는다(가드는 반드시 메서드 단위).
  // 방어 순서: 인증(401) → 쓰기게이트(403) → payload 검증(400).
  @Post('/save')
  @UseGuards(PopSessionGuard)
  save(@Body() body: SaveBody) {
    return this.service.save(body);
  }
}
