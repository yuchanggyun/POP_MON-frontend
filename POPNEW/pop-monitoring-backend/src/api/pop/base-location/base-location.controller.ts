import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { BaseLocationService } from './base-location.service';

// ⚠ 컨트롤러는 원시(raw) 반환만. 전역 ResponseInterceptor가 { success, data, meta }로 래핑한다.
//   여기서 { success, data } 수동 래핑하면 이중 봉투가 되어 프론트 getJson 파싱이 깨진다.
@Controller('/api/pop/base/location')
export class BaseLocationController {
  constructor(private readonly service: BaseLocationService) {}

  @Get('/list')
  async list(
    @Query('procLocName') procLocName = '',
    @Query('bizUnit') bizUnit = '0',
  ) {
    return this.service.list(procLocName, Number(bizUnit));
  }

  @Get('/biz-units')
  async bizUnits() {
    return this.service.bizUnits();
  }

  @Post('/save')
  async save(@Body() body: { rows?: unknown }) {
    return this.service.save(body?.rows);
  }
}
