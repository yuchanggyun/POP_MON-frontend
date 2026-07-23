import { Body, Controller, ForbiddenException, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SvcReceptionService } from './reception.service';

@ApiTags('SVC reception')
@Controller('/api/svc/reception')
export class SvcReceptionController {
  constructor(private readonly service: SvcReceptionService) {}

  /** 서비스접수 단건 조회 (마스터 + 시트) — recvSeq 쿼리파라미터 필수(원 SP 계약) */
  @Get()
  @ApiOperation({ summary: '서비스접수 단건 조회 (RecvSeq 기준)' })
  detail(@Query() query: Record<string, string>) {
    return this.service.detail(query ?? {});
  }

  /**
   * 서비스접수 저장 — 쓰기 게이트 OFF (svc-phase2-recipe STEP D).
   * NET-ZERO 검증 전까지 실제 INSERT/UPDATE 구현·실행 금지. 게이트 활성화 전에는 항상 403.
   */
  @Post('/save')
  @ApiOperation({ summary: '서비스접수 저장 (쓰기 게이트 OFF — 미구현)' })
  save(@Body() _dto: Record<string, unknown>) {
    if (!process.env.SVC_WRITE_ENABLED) {
      throw new ForbiddenException('쓰기 비활성');
    }
    // NET-ZERO 검증 후 별도 개방 — 실제 저장 로직은 여기 구현하지 않는다.
    throw new ForbiddenException('쓰기 비활성');
  }
}
