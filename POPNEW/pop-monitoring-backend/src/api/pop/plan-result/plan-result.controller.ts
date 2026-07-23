import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PlanResultService } from './plan-result.service';
import { PlanResultAuxRowsQueryDto, PlanResultRowsQueryDto } from './dto/request';

/**
 * POP 공정계획결과조회_evdm (PgmSeq 2003597) 웹 버전 API.
 * 조회 전용 화면 — 전부 GET/READ-ONLY.
 * (설계: docs/superpowers/specs/2026-07-22-pop-web-batch1-readonly-design.md)
 */
@ApiTags('POP Plan Result')
@Controller('/api/pop/plan-result')
export class PlanResultController {
  constructor(private readonly service: PlanResultService) {}

  /** 생산사업장 콤보 — 코드헬프 60001 (브리프 D표 콤보 소스 미검출 대응) */
  @Get('/fact-units')
  @ApiOperation({ summary: '생산사업장 목록' })
  fetchFactUnits() {
    return this.service.fetchFactUnits();
  }

  /** 본조회 — SSNew 결과그리드 (25컬럼) */
  @Get('/rows')
  @ApiOperation({ summary: 'POP 공정계획결과조회 (본조회, SSNew)' })
  fetchRows(@Query() query: PlanResultRowsQueryDto) {
    return this.service.fetchRows(query);
  }

  /** 보조조회 — GridCanvasC16 (실렌더 여부 Task 7 판정 대기, 브리프 §H-1) */
  @Get('/aux-rows')
  @ApiOperation({ summary: 'POP 공정계획결과조회 (보조조회, GridCanvasC16)' })
  fetchAuxRows(@Query() query: PlanResultAuxRowsQueryDto) {
    return this.service.fetchAuxRows(query);
  }
}
