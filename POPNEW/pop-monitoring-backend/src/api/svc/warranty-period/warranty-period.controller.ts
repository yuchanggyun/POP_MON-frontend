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
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SvcWarrantyPeriodService } from './warranty-period.service';
import { UpdateWarrantyDto } from './dto/update-warranty.dto';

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
   */
  @Put(':assureSeq')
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
   */
  @Delete(':assureSeq')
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
