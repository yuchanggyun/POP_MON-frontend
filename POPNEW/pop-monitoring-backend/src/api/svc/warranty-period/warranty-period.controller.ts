import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  ParseIntPipe,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PopSessionGuard } from '../../../common/auth/pop-session.guard';
import { SvcWarrantyPeriodService } from './warranty-period.service';
import { UpdateWarrantyDto } from './dto/update-warranty.dto';

/**
 * 총괄 9회차(R-26 확대 봉쇄) B그룹 — 게이트는 있었으나 **인증이 없었다**.
 * 게이트를 켜는 순간 무인증 개방이 되므로 게이트 앞에 401을 세운다.
 * ⚠ 가드는 **메서드 단위**로만 — 클래스 레벨로 올리면 `@Get` 목록조회가 401로 죽는다.
 *   `:3003` 생존 확인 관용구가 `GET /api/svc/warranty-period` → **400이면 정상**
 *   (AGENT-BOOTSTRAP §1-B)이라, 여기에 가드를 걸면 전사 헬스체크 절차까지 깨진다.
 */
@ApiTags('SVC warranty-period')
@Controller('/api/svc/warranty-period')
export class SvcWarrantyPeriodController {
  constructor(private readonly service: SvcWarrantyPeriodService) {}

  @Get()
  list(@Query() query: Record<string, string>) {
    return this.service.list(query ?? {});
  }

  /**
   * 보증기간 수정 — 화면별 쓰기 게이트(SVC_WRITE_ENABLED_WARRANTY, Task E1). 미설정 시
   * 403(현행 유지). 통과 시 service.update(Task B1, evdm_SSIASAssureSave UPDATE 분기)로
   * 위임 — dto 5필드(AssureDateFr/To·Remark·BuyerSellDate·BuyerCustSeq)는 전체-대체
   * semantics이므로 write repository가 누락 필드를 400으로 거부한다. ⚠이 태스크에서는
   * 게이트를 켜지 않는다(env 미설정 유지).
   *
   * ⚠ 9회차: 게이트 앞에 `@UseGuards(PopSessionGuard)`가 섰다(인증 401 → 게이트 403 → 400).
   */
  @Put(':assureSeq')
  @UseGuards(PopSessionGuard)
  update(
    @Param('assureSeq', ParseIntPipe) assureSeq: number,
    @Body() body: UpdateWarrantyDto,
  ) {
    if (!process.env.SVC_WRITE_ENABLED_WARRANTY) {
      throw new ForbiddenException('쓰기 비활성');
    }
    return this.service.update(assureSeq, body);
  }

  /**
   * 보증기간 행 삭제 — 화면별 쓰기 게이트(SVC_WRITE_ENABLED_WARRANTY, Task E1). 통과 시
   * service.remove(Task B1, evdm_SSIASAssureSave DELETE 분기)로 위임. userSeq(감사 귀속,
   * FIX2)는 DELETE에 바디를 안 쓰는 이 화면 관례상 쿼리파라미터로 받는다(선택, 미지정 시 0).
   *
   * ⚠ 9회차: 게이트 앞에 `@UseGuards(PopSessionGuard)`가 섰다(인증 401 → 게이트 403).
   *   쿼리 `userSeq`는 여전히 위조 가능 — 세션 유도 전환은 별도 태스크로 남긴다.
   */
  @Delete(':assureSeq')
  @UseGuards(PopSessionGuard)
  remove(
    @Param('assureSeq', ParseIntPipe) assureSeq: number,
    @Query('userSeq') userSeqRaw?: string,
  ) {
    if (!process.env.SVC_WRITE_ENABLED_WARRANTY) {
      throw new ForbiddenException('쓰기 비활성');
    }
    const userSeq = userSeqRaw !== undefined ? Number(userSeqRaw) : undefined;
    return this.service.remove(assureSeq, Number.isFinite(userSeq) ? userSeq : undefined);
  }
}
