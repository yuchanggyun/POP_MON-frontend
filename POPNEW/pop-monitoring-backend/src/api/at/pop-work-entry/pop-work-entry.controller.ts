import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PopWorkEntryService } from './pop-work-entry.service';
import {
  PopZonesQueryDto,
  PopWorkersQueryDto,
  PopPlansQueryDto,
  PopProcsQueryDto,
  PopProcWorkersQueryDto,
} from './dto/request';

/**
 * POP 공정실적등록(N)_evdm (PgmSeq 2003741) 웹 버전 — 조회 전용 API.
 * 쓰기(시작/종료/실적삭제 등)는 승인 전까지 엔드포인트 미제공 (읽기 전용 게이트).
 */
@ApiTags('AT POP Work Entry')
@Controller('/api/at/pop-work-entry')
export class PopWorkEntryController {
  constructor(private readonly service: PopWorkEntryService) {}

  /** 작업장(구역) 목록 — SS1 */
  @Get('/zones')
  @ApiOperation({ summary: '작업구역 목록 (전체 작업구역 조회)' })
  fetchZones(@Query() query: PopZonesQueryDto) {
    return this.service.fetchZones(query);
  }

  /** 작업자 선택 목록(2단 배치) — SS2 */
  @Get('/workers')
  @ApiOperation({ summary: '작업자 선택 목록 (부서 기준 2단 배치)' })
  fetchWorkers(@Query() query: PopWorkersQueryDto) {
    return this.service.fetchWorkers(query);
  }

  /** 생산계획 목록 — SS6 */
  @Get('/plans')
  @ApiOperation({ summary: '생산계획 목록 (작업구역별)' })
  fetchPlans(@Query() query: PopPlansQueryDto) {
    return this.service.fetchPlans(query);
  }

  /** 공정 목록 — SS3 */
  @Get('/procs')
  @ApiOperation({ summary: '공정 목록 (생산계획별 공정흐름/공정)' })
  fetchProcs(@Query() query: PopProcsQueryDto) {
    return this.service.fetchProcs(query);
  }

  /** 투입 작업자 목록 — SS5 */
  @Get('/proc-workers')
  @ApiOperation({ summary: '투입 작업자 목록 (공정별)' })
  fetchProcWorkers(@Query() query: PopProcWorkersQueryDto) {
    return this.service.fetchProcWorkers(query);
  }
}
