import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ProcErrorService } from './proc-error.service';
import { ProcErrorDashboardQueryDto } from './dto/request';

/**
 * POP 공정이상(이상발생현황) 대시보드 API.
 * 원화면 FrmPDPOPProcErrorInfo_evdm (PgmSeq 2003811) 조회 SP 기반 — 전부 GET/READ-ONLY.
 * (설계: docs/superpowers/specs/2026-07-13-pop-proc-error-dashboard-design.md)
 */
@ApiTags('POP Proc Error')
@Controller('/api/pop/proc-error')
export class ProcErrorController {
  constructor(private readonly service: ProcErrorService) {}

  /** KPI + 분포 + 미결목록 + 부서 처리상태 통합 대시보드 */
  @Get('/dashboard')
  @ApiOperation({ summary: '공정이상 대시보드 (조회 전용)' })
  fetchDashboard(@Query() query: ProcErrorDashboardQueryDto) {
    return this.service.fetchDashboard(query);
  }
}
