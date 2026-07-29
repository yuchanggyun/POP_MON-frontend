import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { PopSessionGuard } from '../../../common/auth/pop-session.guard';
import { ProcSpecService } from './proc-spec.service';
import type { SaveBody } from './proc-spec.service';

/**
 * 총괄 9회차(R-26 확대 봉쇄) B그룹 — 게이트는 있었으나(POP_META_PROCSPEC_WRITE_ENABLED,
 * service 내부) **인증이 없었다**. 총괄 런타임 실증: 쿠키·헤더 없는
 * `POST /api/pop/base/proc-spec/save {}` → 403 = 게이트가 막고 있을 뿐 인증 계층은 부재.
 * 게이트를 켜는 순간 무인증 개방이 된다 — 그래서 게이트보다 앞에 401을 세운다.
 *
 * ⚠ 가드는 **메서드 단위**로만 건다 — 클래스 레벨로 올리면 `@Get` 5개가 401로 죽어
 *   공정스펙 화면이 조회조차 못 한다.
 * 프론트(`pop/base/proc-spec/Client.tsx`)는 이미 엔진 `postRaw`(credentials:"include") 경유라
 * 전송층 수정이 불필요한 유일한 케이스다(S-13 확인 완료).
 */
@Controller('/api/pop/base/proc-spec')
export class ProcSpecController {
  constructor(private readonly service: ProcSpecService) {}

  @Get('/list')
  list(@Query('templateSeq') templateSeq = '0', @Query('bizUnit') bizUnit = '0') {
    return this.service.list(Number(templateSeq), Number(bizUnit));
  }
  @Get('/proc-types')
  procTypes(@Query('templateSeq') templateSeq = '0') {
    return this.service.procTypes(Number(templateSeq));
  }
  @Get('/items')
  items(@Query('templateSeq') templateSeq = '0', @Query('procTypeSeq') procTypeSeq = '0') {
    return this.service.items(Number(templateSeq), Number(procTypeSeq));
  }
  @Get('/lookups')
  lookups() { return this.service.lookups(); }
  @Get('/spec-detail')
  specDetail(@Query('specSeq') specSeq = '0') { return this.service.specDetail(Number(specSeq)); }

  @Post('/save')
  @UseGuards(PopSessionGuard)
  save(@Body() body: SaveBody) { return this.service.save(body); }
}
