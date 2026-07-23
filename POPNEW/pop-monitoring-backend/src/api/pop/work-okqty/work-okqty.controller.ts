import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { WorkOkqtyService } from './work-okqty.service';
import { WorkOkqtyQueryDto } from './dto/request';

/**
 * POP공수(양품수량) 조회_EVDM (PgmSeq 2003743) 웹 버전 API.
 * 조회 전용 화면 — 전부 GET/READ-ONLY.
 * 원화면은 조회+양품수량(OKQty) 입력+생산실적저장 겸용이나, 웹 범위는 조회만
 * (브리프 §H.3 — 저장 체인은 스펙 범위 제외, 엔드포인트 없음).
 * (근거: .tmp/pop-web-batch1/briefs/pop-web-batch1-work-okqty-brief.md)
 */
@ApiTags('POP WorkOkqty')
@Controller('/api/pop/work-okqty')
export class WorkOkqtyController {
  constructor(private readonly service: WorkOkqtyService) {}

  /** 생산사업장 콤보 — 코드헬프 60001 */
  @Get('/fact-units')
  @ApiOperation({ summary: '생산사업장 목록' })
  fetchFactUnits() {
    return this.service.fetchFactUnits();
  }

  @Get('/rows')
  @ApiOperation({ summary: 'POP공수(양품수량) 조회' })
  fetchRows(@Query() query: WorkOkqtyQueryDto) {
    return this.service.fetchRows(query);
  }
}
