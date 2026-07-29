import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { PopSessionGuard } from '../../../../common/auth/pop-session.guard';
import { ApplyService } from './apply.service';

/**
 * 쓰기 게이트 키 — 총괄 9회차(R-26) **신설**. 종전엔 가드도 게이트도 없었다
 * (= 끌 수단조차 없는 무인증 쓰기 1경로. 9회차 신규 발견분).
 * ⚠ `.env`에 넣지 않는다 = 기본 OFF(403). 여는 값은 정확히 `=true`.
 */
const WRITE_GATE = 'POP_META_APPLY_WRITE_ENABLED';

function assertWriteEnabled(): void {
  if (process.env[WRITE_GATE] !== 'true') {
    throw new ForbiddenException(
      `템플릿 재적용 쓰기가 비활성화되어 있습니다 (${WRITE_GATE}).`,
    );
  }
}

// 컨트롤러 raw 반환. 전역 ResponseInterceptor가 {success,data,meta} 래핑.
//
// 총괄 9회차(R-26 확대 봉쇄): 재적용 실행(execute)에 세션 가드 + 쓰기 게이트.
// ⚠ 가드는 **메서드 단위**로만 건다 — 클래스 레벨로 올리면 `@Get /targets`·`/preview`가 401로
//   죽어 재적용 화면이 대상 목록조차 못 띄운다. preview는 무쓰기 진단이라 무인증을 유지한다.
@Controller('/api/pop/meta/apply')
export class ApplyController {
  constructor(private readonly service: ApplyService) {}

  @Get('/targets')
  targets() {
    return this.service.targets();
  }

  @Get('/preview')
  preview(
    @Query('prodPlanSeq') prodPlanSeq: string,
    @Query('popProcSeq') popProcSeq: string,
    @Query('toTemplateSeq') toTemplateSeq: string,
  ) {
    return this.service.preview({ prodPlanSeq, popProcSeq, toTemplateSeq });
  }

  @Post('/execute')
  @UseGuards(PopSessionGuard)
  execute(@Body() body: unknown) {
    assertWriteEnabled();
    return this.service.execute(body);
  }
}
