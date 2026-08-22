import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { PopSessionGuard } from '../../../common/auth/pop-session.guard';
import { PlanResultViewService } from './plan-result-view.service';
import type { SaveBody } from './plan-result-view.service';

// 기본 7일 창(화면9 결정 재사용). YYYYMMDD.
function ymd(d: Date): string {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

const YMD_RE = /^\d{8}$/;

/**
 * 화면10(2003597) — GET 조회 2엔드포인트 + POST 쓰기 1종(shiftAll/Task 3).
 * ★라우트는 slash(`/api/pop/plan/result`) — batch1 구현(`src/api/pop/plan-result/`)의
 *   dash 라우트(`/api/pop/plan-result`)와 상이해 충돌 없음(총괄 결정 2026-08-23).
 */
@Controller('/api/pop/plan/result')
export class PlanResultViewController {
  constructor(private readonly service: PlanResultViewService) {}

  @Get('/list')
  list(
    @Query('prodPlanNo') prodPlanNo = '',
    @Query('factUnit') factUnit = '0',
    @Query('templateSeq') templateSeq = '0',
    @Query('srtDate') srtDate = '',
    @Query('endDate') endDate = '',
    @Query('procTypeSeq') procTypeSeq = '0',
    @Query('ifDate') ifDate = '2000282001',
  ) {
    const today = new Date();
    const srt = YMD_RE.test(srtDate) ? srtDate : ymd(today);
    const end = YMD_RE.test(endDate) ? endDate : ymd(new Date(today.getTime() + 7 * 86400000));
    return this.service.list({
      prodPlanNo,
      factUnit: Number(factUnit),
      templateSeq: Number(templateSeq),
      srtDate: srt,
      endDate: end,
      procTypeSeq: Number(procTypeSeq),
      ifDate,
    });
  }

  @Get('/lookups')
  lookups() { return this.service.lookups(); }

  @Post('/shift-all')
  @UseGuards(PopSessionGuard)
  shiftAll(@Body() body: SaveBody) { return this.service.shiftAll(body); }
}
