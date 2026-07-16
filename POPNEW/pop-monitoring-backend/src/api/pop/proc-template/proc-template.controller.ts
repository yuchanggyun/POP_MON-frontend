import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ProcTemplateService } from './proc-template.service';
import type { SaveBody } from './proc-template.service';

// ⚠ 컨트롤러는 원시(raw) 반환만. 전역 ResponseInterceptor가 { success, data, meta }로 래핑한다.
@Controller('/api/pop/base/proc-template')
export class ProcTemplateController {
  constructor(private readonly service: ProcTemplateService) {}

  @Get('/list')
  list(@Query('templateName') templateName = '') {
    return this.service.list(templateName);
  }

  @Get('/detail')
  detail(@Query('templateSeq') templateSeq = '0') {
    return this.service.detail(Number(templateSeq));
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
