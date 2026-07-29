import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { PopSessionGuard } from '../../../common/auth/pop-session.guard';
import { SessionUserSeq } from '../../../common/auth/session-user.decorator';
import { PdRouItemProcTypeService } from './pd-rou-item-proc-type.service';
import type { SaveBody } from './pd-rou-item-proc-type.service';

/**
 * 품목별공정흐름유형등록 (969).
 *
 * 방어 순서: 인증 401 → 쓰기게이트 403 → payload 400.
 * 조회는 무인증(기존 화면 규약), 쓰기는 `PopSessionGuard` + 세션 userSeq(감사 위조 차단).
 *
 * ⚠ 컨트롤러는 원시(raw) 반환만. 전역 ResponseInterceptor가 래핑한다.
 */
@Controller('/api/pd/rou/item-proc-type')
export class PdRouItemProcTypeController {
  constructor(private readonly service: PdRouItemProcTypeService) {}

  @Get('/list')
  list(@Query() q: Record<string, unknown>) {
    return this.service.list(q);
  }

  @Post('/save')
  @UseGuards(PopSessionGuard)
  save(@Body() body: SaveBody, @SessionUserSeq() userSeq: number) {
    return this.service.save(body, userSeq);
  }
}
