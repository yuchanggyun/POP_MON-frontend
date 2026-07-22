import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApplyService } from './apply.service';

// 컨트롤러 raw 반환. 전역 ResponseInterceptor가 {success,data,meta} 래핑.
@Controller('/api/pop/meta/apply')
export class ApplyController {
  constructor(private readonly service: ApplyService) {}

  @Get('/targets')
  targets() {
    return this.service.targets();
  }

  @Get('/preview')
  preview(
    @Query('prodPlanSeq') prodPlanSeq: string,
    @Query('popProcSeq') popProcSeq: string,
    @Query('toTemplateSeq') toTemplateSeq: string,
  ) {
    return this.service.preview({ prodPlanSeq, popProcSeq, toTemplateSeq });
  }

  @Post('/execute')
  execute(@Body() body: unknown) {
    return this.service.execute(body);
  }
}
