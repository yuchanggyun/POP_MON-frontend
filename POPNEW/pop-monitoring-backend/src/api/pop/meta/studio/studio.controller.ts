import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { PopSessionGuard } from '../../../../common/auth/pop-session.guard';
import { StudioService } from './studio.service';

/**
 * 쓰기 게이트 키 — 총괄 9회차(R-26) **신설**. 종전엔 가드도 게이트도 없었다
 * (= 끌 수단조차 없는 무인증 쓰기 2경로. 9회차 신규 발견분).
 * ⚠ `.env`에 넣지 않는다 = 기본 OFF(403). 여는 값은 정확히 `=true`.
 */
const WRITE_GATE = 'POP_META_STUDIO_WRITE_ENABLED';

function assertWriteEnabled(): void {
  if (process.env[WRITE_GATE] !== 'true') {
    throw new ForbiddenException(
      `템플릿 스튜디오 쓰기가 비활성화되어 있습니다 (${WRITE_GATE}).`,
    );
  }
}

// 컨트롤러 raw 반환. 전역 ResponseInterceptor가 {success,data,meta} 래핑.
//
// 총괄 9회차(R-26 확대 봉쇄): 개정(revise)·활성 승격(activate) 두 쓰기에 세션 가드 + 쓰기 게이트.
// ⚠ 가드는 **메서드 단위**로만 건다 — 클래스 레벨로 올리면 `@Get /templates`·`/detail`이 401로
//   죽어 스튜디오 화면이 통째로 빈 화면이 된다.
@Controller('/api/pop/meta/studio')
export class StudioController {
  constructor(private readonly service: StudioService) {}

  @Get('/templates')
  templates() {
    return this.service.templates();
  }

  @Get('/templates/:templateSeq/detail')
  detail(@Param('templateSeq') templateSeq: string) {
    return this.service.detail(Number(templateSeq));
  }

  @Post('/templates/:templateSeq/revise')
  @UseGuards(PopSessionGuard)
  revise(@Param('templateSeq') templateSeq: string, @Body() body: unknown) {
    assertWriteEnabled();
    return this.service.revise(Number(templateSeq), body);
  }

  @Post('/templates/:templateSeq/activate')
  @UseGuards(PopSessionGuard)
  activate(@Param('templateSeq') templateSeq: string) {
    assertWriteEnabled();
    return this.service.activate(Number(templateSeq));
  }

  /** 복제(2026-09-03) — 선택 버전을 새 계보(v1 초안)로 통째 복사. 개정·승격과 동일한 가드+게이트. */
  @Post('/templates/:templateSeq/clone')
  @UseGuards(PopSessionGuard)
  clone(@Param('templateSeq') templateSeq: string, @Body() body: unknown) {
    assertWriteEnabled();
    return this.service.clone(Number(templateSeq), body);
  }
}
