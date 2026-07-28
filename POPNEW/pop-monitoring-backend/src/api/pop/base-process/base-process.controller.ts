import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { PopSessionGuard } from '../../../common/auth/pop-session.guard';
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

  /**
   * 총괄 8회차 — 무인증 쓰기 경로 봉쇄. 근거·표준형은 `base-location.controller.ts` save 주석 참조.
   * 게이트 POP_META_BASEPROC_WRITE_ENABLED=true라 무인증 도달 시 실제로 운영 DB에 쓴다.
   * 조회(@Get)는 무인증 유지 — 기존 화면 규약.
   */
  @Post('/save')
  @UseGuards(PopSessionGuard)
  save(@Body() body: SaveBody) {
    return this.service.save(body);
  }
}
