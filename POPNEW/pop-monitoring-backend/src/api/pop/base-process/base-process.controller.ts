import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { BaseProcessService } from './base-process.service';
import type { SaveBody } from './base-process.service';

// ⚠ 컨트롤러는 원시(raw) 반환만. 전역 ResponseInterceptor가 { success, data, meta }로 래핑한다.
@Controller('/api/pop/base/base-process')
export class BaseProcessController {
  constructor(private readonly service: BaseProcessService) {}

  @Get('/list')
  list(@Query('procName') procName = '') {
    return this.service.list(procName);
  }

  @Get('/detail')
  detail(@Query('procSeq') procSeq = '0') {
    return this.service.detail(Number(procSeq));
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
