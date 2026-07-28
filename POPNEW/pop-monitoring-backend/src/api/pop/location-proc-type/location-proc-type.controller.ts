import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { PopSessionGuard } from '../../../common/auth/pop-session.guard';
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

  /**
   * 총괄 8회차 — 무인증 쓰기 경로 봉쇄. 근거·표준형은 `base-location.controller.ts` save 주석 참조.
   * 게이트 POP_META_LOCPROC_WRITE_ENABLED=true라 무인증 도달 시 실제로 운영 DB에 쓴다.
   * 조회(@Get)는 무인증 유지 — 기존 화면 규약.
   */
  @Post('/save')
  @UseGuards(PopSessionGuard)
  save(@Body() body: { rows?: unknown }) {
    return this.service.save(body?.rows);
  }
}
