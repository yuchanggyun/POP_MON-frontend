import { Controller, Get, Query } from '@nestjs/common';
import { ApiExtraModels, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiOkStandard } from 'src/common/decorators/api-ok-response.decorator';
import { MonitoringService } from './monitoring.service';
import {
  MonitoringOverviewItemResponseDto,
  MonitoringOverviewResponseDto,
  MonitoringUnitDetailResponseDto,
  MonitoringUnitListResponseDto,
  MonitoringUnitResolveResponseDto,
} from './dto/response';
import {
  MonitoringDailyQueryDto,
  MonitoringProcessesQueryDto,
  MonitoringRealtimeQueryDto,
  MonitoringUnitDetailQueryDto,
  MonitoringUnitListQueryDto,
  MonitoringUnitResolveQueryDto,
} from './dto/request';

@ApiTags('CP Assembly Monitoring')
@ApiExtraModels(MonitoringOverviewItemResponseDto)
@Controller('/api/cp/assembly/monitoring')
export class MonitoringController {
  constructor(private readonly monitoringService: MonitoringService) {}

  /**
   * GET /api/cp/assembly/monitoring
   * CP 조립 공정 모니터링 전체 현황 조회 (기본: 실시간)
   *
   * Query params:
   * - factUnit: 공장단위 (선택, 기본값: 2)
   */
  @Get()
  @ApiOperation({
    summary: 'CP 조립 공정 모니터링 전체 현황 조회 (기본: 실시간)',
  })
  @ApiOkStandard(MonitoringOverviewResponseDto, {
    description: 'Monitoring overview',
  })
  async findMonitoring(
    @Query() query: MonitoringRealtimeQueryDto,
  ): Promise<MonitoringOverviewResponseDto> {
    return this.monitoringService.findRealtimeData(query);
  }

  /**
   * GET /api/cp/assembly/monitoring/realtime
   * CP 조립 공정 모니터링 실시간 현황 조회
   *
   * Query params:
   * - factUnit: 공장단위 (선택, 기본값: 2)
   */
  @Get('realtime')
  @ApiOperation({ summary: 'CP 조립 공정 모니터링 실시간 현황 조회' })
  @ApiOkStandard(MonitoringOverviewResponseDto, {
    description: 'Monitoring overview (realtime)',
  })
  async findRealtime(
    @Query() query: MonitoringRealtimeQueryDto,
  ): Promise<MonitoringOverviewResponseDto> {
    return this.monitoringService.findRealtimeData(query);
  }

  /**
   * GET /api/cp/assembly/monitoring/daily
   * CP 조립 공정 모니터링 일일 현황 조회
   *
   * Query params:
   * - date: YYYY-MM-DD (필수)
   * - factUnit: 공장단위 (선택, 기본값: 2)
   */
  @Get('daily')
  @ApiOperation({ summary: 'CP 조립 공정 모니터링 일일 현황 조회' })
  @ApiOkStandard(MonitoringOverviewResponseDto, {
    description: 'Monitoring overview (daily)',
  })
  async findDaily(
    @Query() query: MonitoringDailyQueryDto,
  ): Promise<MonitoringOverviewResponseDto> {
    return this.monitoringService.findDailyData(query);
  }

  /**
   * GET /api/cp/assembly/monitoring/processes
   * CP 조립 공정 상태 조회
   *
   * Query params:
   * - factUnit: 공장단위 (선택, 기본값: 2)
   */
  @Get('processes')
  @ApiOperation({ summary: 'CP 조립 공정 상태 조회' })
  @ApiOkStandard(MonitoringOverviewResponseDto, {
    description: 'Process status overview',
  })
  async findProcesses(
    @Query() query: MonitoringProcessesQueryDto,
  ): Promise<MonitoringOverviewResponseDto> {
    return this.monitoringService.findProcesses(query);
  }

  /**
   * GET /api/cp/assembly/monitoring/processes/waiting
   * CP 조립 공정 상태 조회 (대기/재공)
   *
   * Query params:
   * - factUnit: 공장단위 (선택, 기본값: 2)
   */
  @Get('processes/waiting')
  @ApiOperation({ summary: 'CP 조립 공정 상태 조회 (대기/재공)' })
  @ApiOkStandard(MonitoringOverviewResponseDto, {
    description: 'Waiting process status overview',
  })
  async findWaitingProcesses(
    @Query() query: MonitoringProcessesQueryDto,
  ): Promise<MonitoringOverviewResponseDto> {
    return this.monitoringService.findWaitingProcesses(query);
  }

  /**
   * GET /api/cp/assembly/monitoring/units
   * 호기 목록 조회
   *
   * Query params:
   * - prodPlanMonth: 생산계획월 (선택, 예: "202512")
   * - prodPlanSeq: 생산계획순번 (선택)
   * - modelSeq: 모델순번 (선택)
   * - serialNo: 시리얼번호 (선택)
   * - specSeq: 스펙순번 (선택)
   * - factUnit: 공장단위 (선택, 기본값: 2)
   * - workingEndDate: 작업종료일 (선택)
   */
  @Get('units')
  @ApiOperation({ summary: '호기 목록 조회' })
  @ApiOkStandard(MonitoringUnitListResponseDto, {
    description: 'Unit list',
    isArray: true,
  })
  async findUnitList(
    @Query() query: MonitoringUnitListQueryDto,
  ): Promise<MonitoringUnitListResponseDto[]> {
    return this.monitoringService.findUnitList(query);
  }

  /**
   * GET /api/cp/assembly/monitoring/units/resolve
   * 표시 텍스트(모델명 + 호기) → 상세조회 키 역해석
   *
   * Query params:
   * - modelName: 모델명 (필수)
   * - serialNo: 호기 (필수, 호기 없는 라인은 빈 문자열)
   * - factUnit: 공장단위 (선택, 기본값: 2)
   */
  @Get('units/resolve')
  @ApiOperation({ summary: '모델명+호기로 상세조회 키 역해석' })
  @ApiOkStandard(MonitoringUnitResolveResponseDto, {
    description: 'Unit key (null when not found)',
    nullable: true,
  })
  async findUnitKey(
    @Query() query: MonitoringUnitResolveQueryDto,
  ): Promise<MonitoringUnitResolveResponseDto | null> {
    return this.monitoringService.findUnitKey(query);
  }

  /**
   * GET /api/cp/assembly/monitoring/units/detail
   * 특정 호기 공정 상세 조회
   *
   * Query params:
   * - prodPlanSeq: 생산계획순번 (필수)
   * - modelSeq: 모델순번 (필수)
   * - serialNo: 시리얼번호 (필수)
   * - specSeq: 스펙순번 (선택, 기본값: 0)
   * - factUnit: 공장단위 (선택, 기본값: 2)
   * - workingEndDate: 작업종료일 (선택, 기본값: "")
   */
  @Get('units/detail')
  @ApiOperation({ summary: '특정 호기 공정 상세 조회' })
  @ApiOkStandard(MonitoringUnitDetailResponseDto, {
    description: 'Unit detail (null when not found)',
    nullable: true,
  })
  async findUnitDetail(
    @Query() query: MonitoringUnitDetailQueryDto,
  ): Promise<MonitoringUnitDetailResponseDto | null> {
    return this.monitoringService.findUnitDetail(query);
  }
}
