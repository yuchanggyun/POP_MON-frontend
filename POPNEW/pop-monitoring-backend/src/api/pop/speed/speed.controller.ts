import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SpeedService } from './speed.service';
import {
  SpeedFactUnitQueryDto,
  SpeedFlowStepsQueryDto,
  SpeedRangeQueryDto,
  SpeedStepUnitsQueryDto,
} from './dto/request';

/**
 * POP 공정별 생산속도 분석 (주간계획 (7)). 전부 GET/READ-ONLY.
 * 2026-07-16 구조 교정: 공정흐름 단일축 → 흐름 → 세부공정 2계층.
 * (프로브: docs/superpowers/specs/2026-07-16-pop-speed-structure-probe.md)
 */
@ApiTags('POP Speed')
@Controller('/api/pop/speed')
export class SpeedController {
  constructor(private readonly service: SpeedService) {}

  /** 공정흐름 랭킹 (실작업h + 리드타임일 + 체류일) */
  @Get('/flows')
  @ApiOperation({ summary: '공정흐름 속도 랭킹 (실작업h/리드타임일/체류일)' })
  fetchFlowSpeeds(@Query() query: SpeedRangeQueryDto) {
    return this.service.fetchFlowSpeeds(query);
  }

  /** 흐름 하위 세부공정 흐름도 (ProcNo 순서) */
  @Get('/flow-steps')
  @ApiOperation({ summary: '세부공정 흐름도 + 단계별 속도' })
  fetchFlowSteps(@Query() query: SpeedFlowStepsQueryDto) {
    return this.service.fetchFlowSteps(query);
  }

  /** 세부공정 미종결 호기 (4중키 — 팬아웃 교정) */
  @Get('/step-units')
  @ApiOperation({ summary: '세부공정 미종결 호기' })
  fetchStepUnits(@Query() query: SpeedStepUnitsQueryDto) {
    return this.service.fetchStepUnits(query);
  }

  /** 병목 랭킹 (소요일 AVG/MAX + 대기·중단/진행/완료) — /monit/overview 공유 */
  @Get('/bottlenecks')
  @ApiOperation({ summary: '병목 공정 랭킹' })
  fetchBottlenecks(@Query() query: SpeedRangeQueryDto) {
    return this.service.fetchBottlenecks(query);
  }

  /** 주별 평균 소요일 추이 (3개월, 종료 작업 기준) */
  @Get('/weekly-trend')
  @ApiOperation({ summary: '주간 소요일 추이' })
  fetchWeeklyTrend(@Query() query: SpeedFactUnitQueryDto) {
    return this.service.fetchWeeklyTrend(query);
  }

  /** 완성 로트 (전공정완료 기반, 완성확인 미운영 라인 대체지표) */
  @Get('/completed-lots')
  @ApiOperation({ summary: '완성 로트 (전공정완료 기반)' })
  fetchCompletedLots(@Query() query: SpeedRangeQueryDto) {
    return this.service.fetchCompletedLots(query);
  }
}
