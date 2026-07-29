import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { MmOutReqItemQueryDto } from './dto/request';
import { MmOutReqItemService } from './mm-out-req-item.service';

/**
 * 자재출고요청품목조회_evdm (PgmSeq 2002757 / FrmPDSFCWorkReportList_evdm) 웹 버전 API.
 *
 * 조회 전용 화면 — 전부 GET/READ-ONLY.
 * 원화면의 '일괄출고체크'(EVDM_SPDMMOutReqOutCheck/All)·확정(_SCOMConfirm)은
 * 1차 배치 범위에서 제외했다(설계 스펙 §1 범위 제외). SP 화이트리스트가 구조적으로 차단한다.
 *
 * (근거: docs/superpowers/specs/2026-07-28-mm-out-web-design.md)
 */
@ApiTags('POP MmOutReqItem')
@Controller('/api/pop/mm-out-req-item')
export class MmOutReqItemController {
  constructor(private readonly service: MmOutReqItemService) {}

  /** 생산사업장 콤보 — 코드헬프 60001 */
  @Get('/fact-units')
  @ApiOperation({ summary: '생산사업장 목록' })
  fetchFactUnits() {
    return this.service.fetchFactUnits();
  }

  /** 요청부서 콤보 — 코드헬프 10010 (343건) */
  @Get('/depts')
  @ApiOperation({ summary: '요청부서 목록' })
  fetchDepts() {
    return this.service.fetchDepts();
  }

  /** 창고 콤보(입고·출고 공용) — 코드헬프 10006 (396건) */
  @Get('/warehouses')
  @ApiOperation({ summary: '창고 목록 (입고/출고 공용)' })
  fetchWarehouses() {
    return this.service.fetchWarehouses();
  }

  /** 요청자 검색 — 코드헬프 10009 (2,936건이라 키워드 필수) */
  @Get('/emps')
  @ApiOperation({ summary: '요청자 검색 (keyword 필수)' })
  @ApiQuery({ name: 'keyword', required: true, description: '사원명 부분일치' })
  fetchEmps(@Query('keyword') keyword?: string) {
    return this.service.fetchEmps(keyword);
  }

  /**
   * ★ S-10 표준형 — 조회 1회 = SP 1회 = 스냅샷 1개.
   *   `page`·`pageSize`는 폐지됐고 넘기면 400이다. 표시 분할은 화면이 한다.
   */
  @Get('/rows')
  @ApiOperation({
    summary:
      '자재출고요청품목조회_evdm 조회 (단일 스냅샷 · 서버 페이징 폐지 S-10)',
    description:
      '응답: {rows, rowCount, total(atCap이면 null), atCap, capN, capSource, ' +
      'totals, totalsPartial, elapsedMs, timeoutMs}. ' +
      'page/pageSize를 보내면 400 — 페이지마다 SP를 재실행하던 방식은 폐지됐다.',
  })
  fetchRows(@Query() query: MmOutReqItemQueryDto) {
    return this.service.fetchRows(query);
  }
}
