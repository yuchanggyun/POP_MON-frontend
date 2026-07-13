import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { UnitProgressService } from './unit-progress.service';
import {
  UnitProgressFiltersQueryDto,
  UnitProgressUnitsQueryDto,
} from './dto/request/unit-progress.query.dto';

@ApiTags('POP Unit Progress')
@Controller('/api/pop/unit-progress')
export class UnitProgressController {
  constructor(private readonly service: UnitProgressService) {}

  /** 사업부/기종 콤보 (스펙 §4) */
  @Get('filters')
  @ApiOperation({ summary: 'POP 호기별 진도 — 필터 콤보' })
  findFilters(@Query() query: UnitProgressFiltersQueryDto) {
    return this.service.findFilters(query);
  }

  /** 호기 리스트 — 원본 SP1 파리티 + 진행률 병합 */
  @Get('units')
  @ApiOperation({ summary: 'POP 호기별 진도 — 호기 리스트(월 기준)' })
  findUnits(@Query() query: UnitProgressUnitsQueryDto) {
    return this.service.findUnits(query);
  }

  /** 호기 상세 — 요약 + 로케이션별 공정카드 + 작업 상세 */
  @Get('units/:prodPlanSeq')
  @ApiOperation({ summary: 'POP 호기별 진도 — 호기 상세' })
  findDetail(@Param('prodPlanSeq', ParseIntPipe) prodPlanSeq: number) {
    return this.service.findDetail(prodPlanSeq);
  }
}
