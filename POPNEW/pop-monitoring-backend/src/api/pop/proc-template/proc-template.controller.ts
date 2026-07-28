import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { PopSessionGuard } from '../../../common/auth/pop-session.guard';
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

  /**
   * 총괄 8회차 — 무인증 쓰기 경로 봉쇄. 근거·표준형은 `base-location.controller.ts` save 주석 참조.
   * 게이트 POP_META_PROCTEMPLATE_WRITE_ENABLED=true라 무인증 도달 시 실제로 운영 DB에 쓴다.
   * 조회(@Get)는 무인증 유지 — 기존 화면 규약.
   */
  @Post('/save')
  @UseGuards(PopSessionGuard)
  save(@Body() body: SaveBody) {
    return this.service.save(body);
  }
}
