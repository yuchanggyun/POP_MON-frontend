import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SpeedService } from './speed.service';
import {
  SpeedFactUnitQueryDto,
  SpeedProcessDetailQueryDto,
  SpeedRangeQueryDto,
} from './dto/request';

/**
 * POP 공정별 생산속도 분석 (주간계획 (7)) — 구버전 :3001 kpi-dashboard/
 * bottleneck-analysis 이식. 전부 GET/READ-ONLY.
 * (계획: docs/superpowers/plans/2026-07-13-pop-speed-analysis.md,
 *  프로브: docs/superpowers/specs/2026-07-14-pop-speed-probe.md)
 */
@ApiTags('POP Speed')
@Controller('/api/pop/speed')
export class SpeedController {
  constructor(private readonly service: SpeedService) {}

  /** 공정별 사이클타임 (DailyWorker 세션 기반, 기간 파라미터) */
  @Get('/cycle-times')
  @ApiOperation({ summary: '공정별 평균 사이클타임 (시간)' })
  fetchCycleTimes(@Query() query: SpeedRangeQueryDto) {
    return this.service.fetchCycleTimes(query);
  }

  /** 병목 랭킹 (소요일 AVG/MAX + 대기·중단/진행/완료) */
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

  /** 공정 드릴다운 (미종결 호기 목록 + 소요일 분포) */
  @Get('/process-detail')
  @ApiOperation({ summary: '공정 상세 (미종결 목록 + 분포)' })
  fetchProcessDetail(@Query() query: SpeedProcessDetailQueryDto) {
    return this.service.fetchProcessDetail(query);
  }

  /** 완성 로트 (전공정완료 기반, 완성확인 미운영 라인 대체지표) */
  @Get('/completed-lots')
  @ApiOperation({ summary: '완성 로트 (전공정완료 기반)' })
  fetchCompletedLots(@Query() query: SpeedRangeQueryDto) {
    return this.service.fetchCompletedLots(query);
  }
}
