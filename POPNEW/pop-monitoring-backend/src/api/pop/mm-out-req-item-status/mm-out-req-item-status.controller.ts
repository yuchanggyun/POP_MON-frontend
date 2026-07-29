import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { MmOutReqItemStatusQueryDto } from './dto/request';
import { MmOutReqItemStatusService } from './mm-out-req-item-status.service';

/**
 * 자재출고요청품목현황_evdm (PgmSeq 2003412 / FrmPDSFCWorkReportList3_evdm) 웹 버전 API.
 * 조회 전용 — 전부 GET/READ-ONLY.
 */
@ApiTags('POP MmOutReqItemStatus')
@Controller('/api/pop/mm-out-req-item-status')
export class MmOutReqItemStatusController {
  constructor(private readonly service: MmOutReqItemStatusService) {}

  @Get('/fact-units')
  @ApiOperation({ summary: '생산사업장 목록' })
  fetchFactUnits() {
    return this.service.fetchFactUnits();
  }

  /** ★ S-10 표준형 — 조회 1회 = SP 1회 = 스냅샷 1개. page/pageSize 폐지(400). */
  @Get('/rows')
  @ApiOperation({
    summary:
      '자재출고요청품목현황_evdm 조회 (단일 스냅샷 · 서버 페이징 폐지 S-10)',
    description:
      '응답: {rows, rowCount, total(atCap이면 null), atCap, capN, capSource, ' +
      'totals, totalsPartial, elapsedMs, timeoutMs}. page/pageSize를 보내면 400.',
  })
  fetchRows(@Query() query: MmOutReqItemStatusQueryDto) {
    return this.service.fetchRows(query);
  }
}
