import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { DailyWorkListService } from './daily-work-list.service';
import {
  DailyWorkListTab1QueryDto,
  DailyWorkListTab2QueryDto,
} from './dto/request';

/**
 * POP 공정일정조회_evdm (PgmSeq 2003614) 웹 버전 API.
 * 조회 전용 화면 — 전부 GET/READ-ONLY.
 * (근거: .tmp/pop-web-batch1/briefs/pop-web-batch1-daily-work-list-brief.md)
 */
@ApiTags('POP Daily Work List')
@Controller('/api/pop/daily-work-list')
export class DailyWorkListController {
  constructor(private readonly service: DailyWorkListService) {}

  /** 생산사업장 콤보 — 코드헬프 60001 */
  @Get('/fact-units')
  @ApiOperation({ summary: '생산사업장 목록' })
  fetchFactUnits() {
    return this.service.fetchFactUnits();
  }

  /** Tab1 — 공정일정조회 (SSNew) */
  @Get('/tab1')
  @ApiOperation({ summary: '공정일정조회 (Tab1)' })
  fetchTab1(@Query() query: DailyWorkListTab1QueryDto) {
    return this.service.fetchTab1(query);
  }

  /** Tab2 — 공정작업단계조회 (SSNew2, ModelSeq 또는 SerialNo 1개 이상 필수) */
  @Get('/tab2')
  @ApiOperation({ summary: '공정작업단계조회 (Tab2)' })
  fetchTab2(@Query() query: DailyWorkListTab2QueryDto) {
    return this.service.fetchTab2(query);
  }
}
