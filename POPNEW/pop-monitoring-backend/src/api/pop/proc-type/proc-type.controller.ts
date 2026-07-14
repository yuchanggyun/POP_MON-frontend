import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ProcTypeService } from './proc-type.service';
import type { SaveBody } from './proc-type.service';

// ⚠ 컨트롤러는 원시(raw) 반환만. 전역 ResponseInterceptor가 { success, data, meta }로 래핑한다.
@Controller('/api/pop/base/proc-type')
export class ProcTypeController {
  constructor(private readonly service: ProcTypeService) {}

  @Get('/list')
  list(@Query('procTypeName') procTypeName = '') {
    return this.service.list(procTypeName);
  }

  @Get('/detail')
  detail(@Query('procTypeSeq') procTypeSeq = '0') {
    return this.service.detail(Number(procTypeSeq));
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
