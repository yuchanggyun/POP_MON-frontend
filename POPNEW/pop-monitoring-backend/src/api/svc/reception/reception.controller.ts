import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PopSessionGuard } from '../../../common/auth/pop-session.guard';
import { SvcReceptionService } from './reception.service';
import type { ReceptionWriteInput } from './reception.write.repository';

/**
 * 총괄 9회차(R-26 확대 봉쇄) B그룹 — 게이트는 있었으나 **인증이 없었다**.
 * 게이트를 켜는 순간 무인증 개방이 되므로 게이트 앞에 401을 세운다.
 * ⚠ 가드는 **메서드 단위**로만 — 클래스 레벨로 올리면 `@Get` 단건조회가 401로 죽는다.
 */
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
   * 판매이력 탭 조회 — evdm_SSIASCustRecvItemSalesQuery(DML-0 실측, 조회 전용).
   * ⚠ 라우트 순서: 정적 경로를 루트 @Get 보다 뒤에 둬도 Nest 는 경로 문자열로 구분하므로
   * 충돌 없음(둘 다 GET 이나 경로가 다름).
   */
  @Get('/sales-history')
  @ApiOperation({ summary: '판매이력 탭 조회 (SerialNo/LotNo/BizUnit 기준)' })
  salesHistory(@Query() query: Record<string, string>) {
    return this.service.salesHistory(query ?? {});
  }

  /** 출고요청부품 탭 조회 — EVDM_SSIASCustRecvInOutReqQuery(DML-0 실측, 조회 전용). */
  @Get('/inout-req')
  @ApiOperation({ summary: '출고요청부품 탭 조회 (RecvSeq 기준, 조회 전용)' })
  inOutReq(@Query() query: Record<string, string>) {
    return this.service.inOutReq(query ?? {});
  }

  /**
   * 서비스접수 저장 — 화면별 쓰기 게이트(SVC_WRITE_ENABLED_RECEPTION). 미설정 시 403(현행 유지,
   * Task E1). 통과 시 service.save → ReceptionWriteRepository(Task C1, Check→Save 2단 EXEC,
   * evdm_Tr_TSIASCustRecv 트리거로 보증기간행 연쇄 생성)로 위임. ⚠이 태스크에서는 게이트를
   * 켜지 않는다(env 미설정 유지) — 실 개방은 별도 태스크(E2, 사용자 재확인) 소관.
   *
   * ⚠ 9회차: 게이트 앞에 `@UseGuards(PopSessionGuard)`가 섰다. 방어 순서 = 인증(401) →
   *   게이트(403) → payload(400). body의 userSeq(감사 귀속)는 여전히 위조 가능하다 —
   *   세션 유도로의 전환은 write repository 계약 변경이라 별도 태스크로 남긴다.
   */
  @Post('/save')
  @UseGuards(PopSessionGuard)
  @ApiOperation({ summary: '서비스접수 저장 (세션 인증 + 화면별 쓰기 게이트)' })
  save(@Body() body: ReceptionWriteInput) {
    if (!process.env.SVC_WRITE_ENABLED_RECEPTION) {
      throw new ForbiddenException('서비스접수 쓰기 비활성');
    }
    return this.service.save(body);
  }
}
