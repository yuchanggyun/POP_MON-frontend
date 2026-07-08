import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { LocationProcTypeService } from './location-proc-type.service';

// ⚠ 컨트롤러는 원시(raw) 반환만. 전역 ResponseInterceptor가 { success, data, meta }로 래핑한다.
@Controller('/api/pop/base/location-proc-type')
export class LocationProcTypeController {
  constructor(private readonly service: LocationProcTypeService) {}

  @Get('/list')
  list(
    @Query('procSeq') procSeq = '0',
    @Query('procLocSeq') procLocSeq = '0',
    @Query('bizUnit') bizUnit = '0',
  ) {
    return this.service.list(procSeq, Number(procLocSeq), Number(bizUnit));
  }

  @Get('/lookups')
  lookups() {
    return this.service.lookups();
  }

  @Post('/save')
  save(@Body() body: { rows?: unknown }) {
    return this.service.save(body?.rows);
  }
}
