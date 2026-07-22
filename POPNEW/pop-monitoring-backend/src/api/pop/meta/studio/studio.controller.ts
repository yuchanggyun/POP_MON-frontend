import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { StudioService } from './studio.service';

// 컨트롤러 raw 반환. 전역 ResponseInterceptor가 {success,data,meta} 래핑.
@Controller('/api/pop/meta/studio')
export class StudioController {
  constructor(private readonly service: StudioService) {}

  @Get('/templates')
  templates() {
    return this.service.templates();
  }

  @Get('/templates/:templateSeq/detail')
  detail(@Param('templateSeq') templateSeq: string) {
    return this.service.detail(Number(templateSeq));
  }

  @Post('/templates/:templateSeq/revise')
  revise(@Param('templateSeq') templateSeq: string, @Body() body: unknown) {
    return this.service.revise(Number(templateSeq), body);
  }

  @Post('/templates/:templateSeq/activate')
  activate(@Param('templateSeq') templateSeq: string) {
    return this.service.activate(Number(templateSeq));
  }
}
