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
   * 보증기간 수정 — Phase 2 쓰기 게이트 OFF. evdm_SSIASAssureSave의 UPDATE 분기
   * (AssureDateFr/To, Remark, BuyerSellDate, BuyerCustSeq)에 대응 예정.
   * 실제 UPDATE는 구현·실행하지 않는다 — 게이트 개방은 NET-ZERO 검증 후 별도 태스크.
   */
  @Put(':assureSeq')
  update(
    @Param('assureSeq', ParseIntPipe) assureSeq: number,
    @Body() body: UpdateWarrantyDto,
  ) {
    if (!process.env.SVC_WRITE_ENABLED) {
      throw new ForbiddenException('쓰기 비활성');
    }
    return this.service.update(assureSeq, body);
  }

  /**
   * 보증기간 행 삭제 — Phase 2 쓰기 게이트 OFF. evdm_SSIASAssureSave의 DELETE 분기 대응 예정.
   * 실제 DELETE는 구현·실행하지 않는다.
   */
  @Delete(':assureSeq')
  remove(@Param('assureSeq', ParseIntPipe) assureSeq: number) {
    if (!process.env.SVC_WRITE_ENABLED) {
      throw new ForbiddenException('쓰기 비활성');
    }
    return this.service.remove(assureSeq);
  }
}
