import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ProcTypeWorkService } from './proc-type-work.service';
import {
  ProcTypeWorkModelsQueryDto,
  ProcTypeWorkSpecsQueryDto,
  ProcTypeWorkSummaryQueryDto,
} from './dto/request';

/**
 * POP 공정흐름별 공수집계_evdm (PgmSeq 2003669) 웹 버전 API.
 * 조회 전용 화면 — 전부 GET/READ-ONLY.
 * (설계: docs/superpowers/specs/2026-07-07-pop-proctype-work-summary-web-design.md)
 */
@ApiTags('POP Proc Type Work')
@Controller('/api/pop/proc-type-work')
export class ProcTypeWorkController {
  constructor(private readonly service: ProcTypeWorkService) {}

  /** 생산사업장 콤보 — 코드헬프 60001 */
  @Get('/fact-units')
  @ApiOperation({ summary: '생산사업장 목록' })
  fetchFactUnits() {
    return this.service.fetchFactUnits();
  }

  /** 사양구조 목록 — 코드헬프 2000165 (FactUnit 필수) */
  @Get('/specs')
  @ApiOperation({ summary: '사양구조 목록 (사업장별)' })
  fetchSpecs(@Query() query: ProcTypeWorkSpecsQueryDto) {
    return this.service.fetchSpecs(query);
  }

  /** 기종 목록 — 코드헬프 2000166 (FactUnit+SpecSeq 필수, ModelSeq dedupe) */
  @Get('/models')
  @ApiOperation({ summary: '기종 목록 (사업장+사양구조별)' })
  fetchModels(@Query() query: ProcTypeWorkModelsQueryDto) {
    return this.service.fetchModels(query);
  }

  /** 공정흐름별 공수집계 — 동적 컬럼 + 고정행 + 셀 (조회 버튼) */
  @Get('/summary')
  @ApiOperation({ summary: '공정흐름별 공수집계 (월 기준)' })
  fetchSummary(@Query() query: ProcTypeWorkSummaryQueryDto) {
    return this.service.fetchSummary(query);
  }
}
