import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { WorkMatoutService } from './work-matout.service';
import { WorkMatoutQueryDto } from './dto/request';

/**
 * POP자재출고 작업지시 공수 조회_EVDM (PgmSeq 2003742) 웹 버전 API.
 * 조회 전용 화면 — 전부 GET/READ-ONLY.
 * (근거: .tmp/pop-web-batch1/briefs/pop-web-batch1-work-matout-brief.md)
 */
@ApiTags('POP WorkMatout')
@Controller('/api/pop/work-matout')
export class WorkMatoutController {
  constructor(private readonly service: WorkMatoutService) {}

  /** 생산사업장 콤보 — 코드헬프 60001 (브리프 D표) */
  @Get('/fact-units')
  @ApiOperation({ summary: '생산사업장 목록' })
  fetchFactUnits() {
    return this.service.fetchFactUnits();
  }

  @Get('/rows')
  @ApiOperation({ summary: 'POP자재출고 작업지시 공수 조회_EVDM 조회' })
  fetchRows(@Query() query: WorkMatoutQueryDto) {
    return this.service.fetchRows(query);
  }
}
