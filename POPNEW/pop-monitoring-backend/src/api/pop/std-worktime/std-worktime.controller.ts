import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { StdWorktimeService } from './std-worktime.service';
import { StdWorktimeQueryDto } from './dto/request';

/**
 * POP 기종호기별 작업공수 조회_evdm (PgmSeq 2003803) 웹 버전 API.
 * 조회 전용 화면 — 전부 GET/READ-ONLY (K-WF 저장체인 없음, 브리프 §E/H.4).
 */
@ApiTags('POP StdWorktime')
@Controller('/api/pop/std-worktime')
export class StdWorktimeController {
  constructor(private readonly service: StdWorktimeService) {}

  /** 생산사업장 콤보 — 코드헬프 60001 */
  @Get('/fact-units')
  @ApiOperation({ summary: '생산사업장 목록' })
  fetchFactUnits() {
    return this.service.fetchFactUnits();
  }

  @Get('/rows')
  @ApiOperation({ summary: 'POP 기종호기별 작업공수 조회' })
  fetchRows(@Query() query: StdWorktimeQueryDto) {
    return this.service.fetchRows(query);
  }
}
