import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { PlanCreateService } from './plan-create.service';

// 기본 7일 창(사용자 결정 #4). YYYYMMDD.
function ymd(d: Date): string {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

const YMD_RE = /^\d{8}$/;

/**
 * 화면9(2003590) — GET 조회 4엔드포인트. POST 쓰기 5종(savePlan/saveAll/deleteAll/shiftAll/shiftProc)은
 * Task 3/4에서 추가한다 — service에 해당 메서드가 아직 없으므로 여기 추가하면 tsc가 즉시 깨진다.
 */
@Controller('/api/pop/plan/create')
export class PlanCreateController {
  constructor(private readonly service: PlanCreateService) {}

  @Get('/list')
  list(
    @Query('factUnit') factUnit = '0',
    @Query('srtDate') srtDate = '',
    @Query('endDate') endDate = '',
    @Query('prodPlanNo') prodPlanNo = '',
    @Query('modelSeq') modelSeq = '0',
    @Query('templateSeq') templateSeq = '0',
    @Query('itemClassSeq') itemClassSeq = '0',
  ) {
    const today = new Date();
    const srt = YMD_RE.test(srtDate) ? srtDate : ymd(today);
    const end = YMD_RE.test(endDate) ? endDate : ymd(new Date(today.getTime() + 7 * 86400000));
    return this.service.list({
      factUnit: Number(factUnit),
      srtDate: srt,
      endDate: end,
      prodPlanNo,
      modelSeq: Number(modelSeq),
      templateSeq: Number(templateSeq),
      itemClassSeq: Number(itemClassSeq),
    });
  }

  @Get('/drill-existing')
  drillExisting(@Query('poPProcSeq') poPProcSeq = '0') {
    return this.service.drillExisting(Number(poPProcSeq));
  }

  @Get('/drill-preview')
  drillPreview(
    @Query('templateSeq') templateSeq = '0',
    @Query('procSrtDate') procSrtDate = '',
  ) {
    const seq = Number(templateSeq);
    if (!Number.isFinite(seq) || seq <= 0 || !YMD_RE.test(procSrtDate)) {
      throw new BadRequestException('templateSeq 또는 procSrtDate(YYYYMMDD)가 유효하지 않습니다.');
    }
    return this.service.drillPreview(seq, procSrtDate);
  }

  @Get('/lookups')
  lookups() { return this.service.lookups(); }
}
