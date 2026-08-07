import { Body, Controller, ForbiddenException, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PopSessionGuard } from '../../../common/auth/pop-session.guard';
import { SvcProcessService } from './process.service';
import type { ProcessWriteInput } from './process.write.repository';

/**
 * 서비스처리(2000042) 저장 — P5. 방어 순서 = 인증(401, PopSessionGuard) → 게이트(403,
 * SVC_WRITE_ENABLED_PROCESS 기본 차단) → payload(400). 실 개방은 NET-ZERO 검증 + 사장 확인
 * 후 별도 태스크 소관(reception E2와 동일 정책).
 * 🔴 이 저장은 결재확정 연쇄(_TSIASCustProc_Confirm 1행 생성)를 포함한다 — write repo 주석 참조.
 */
@ApiTags('SVC process')
@Controller('/api/svc/process')
export class SvcProcessController {
  constructor(private readonly service: SvcProcessService) {}

  @Post('/save')
  @UseGuards(PopSessionGuard)
  @ApiOperation({ summary: '서비스처리 저장 (세션 인증 + 화면별 쓰기 게이트, 신규 전용)' })
  save(@Body() body: ProcessWriteInput) {
    if (!process.env.SVC_WRITE_ENABLED_PROCESS) {
      throw new ForbiddenException('서비스처리 쓰기 비활성');
    }
    return this.service.save(body);
  }
}
