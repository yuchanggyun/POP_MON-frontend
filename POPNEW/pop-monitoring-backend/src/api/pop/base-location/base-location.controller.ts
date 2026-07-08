import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { BaseLocationService } from './base-location.service';

@Controller('/api/pop/base/location')
export class BaseLocationController {
  constructor(private readonly service: BaseLocationService) {}

  @Get('/list')
  async list(
    @Query('procLocName') procLocName = '',
    @Query('bizUnit') bizUnit = '0',
  ) {
    return { success: true, data: await this.service.list(procLocName, Number(bizUnit)) };
  }

  @Get('/biz-units')
  async bizUnits() {
    return { success: true, data: await this.service.bizUnits() };
  }

  @Post('/save')
  async save(@Body() body: { rows?: unknown }) {
    return this.service.save(body?.rows);
  }
}
