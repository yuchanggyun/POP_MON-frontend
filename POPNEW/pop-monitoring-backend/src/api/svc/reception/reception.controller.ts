import { Body, Controller, ForbiddenException, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SvcReceptionService } from './reception.service';
import type { ReceptionWriteInput } from './reception.write.repository';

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
   * 서비스접수 저장 — 화면별 쓰기 게이트(SVC_WRITE_ENABLED_RECEPTION). 미설정 시 403(현행 유지,
   * Task E1). 통과 시 service.save → ReceptionWriteRepository(Task C1, Check→Save 2단 EXEC,
   * evdm_Tr_TSIASCustRecv 트리거로 보증기간행 연쇄 생성)로 위임. ⚠이 태스크에서는 게이트를
   * 켜지 않는다(env 미설정 유지) — 실 개방은 별도 태스크(E2, 사용자 재확인) 소관.
   */
  @Post('/save')
  @ApiOperation({ summary: '서비스접수 저장 (화면별 쓰기 게이트)' })
  save(@Body() body: ReceptionWriteInput) {
    if (!process.env.SVC_WRITE_ENABLED_RECEPTION) {
      throw new ForbiddenException('서비스접수 쓰기 비활성');
    }
    return this.service.save(body);
  }
}
