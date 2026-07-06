import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiOkStandard } from 'src/common/decorators/api-ok-response.decorator';
import { AtMonitoringService } from './at-monitoring.service';
import { AtFactUnitQueryDto } from './dto/request';
import {
  AtGridRowResponseDto,
  AtLocationResponseDto,
  AtProcStatusResponseDto,
} from './dto/response';
import { AtGridRowDbDto } from './dto/internal/at-monitoring.db.dto';

@ApiTags('AT Assembly Monitoring')
@Controller('/api/at/assembly')
export class AtMonitoringController {
  constructor(private readonly service: AtMonitoringService) {}

  /**
   * GET /api/at/assembly/today-grid
   * AT 브레이커 라인 금일 작업 카드 그리드 (raw PROC_* row 배열)
   */
  @Get('today-grid')
  @ApiOperation({ summary: 'AT 브레이커 라인 금일 작업 카드 그리드 조회' })
  @ApiOkStandard(AtGridRowResponseDto, {
    description: 'Today grid rows (raw PROC_* columns)',
    isArray: true,
  })
  async findTodayGrid(
    @Query() query: AtFactUnitQueryDto,
  ): Promise<AtGridRowDbDto[]> {
    return this.service.findTodayGrid(query);
  }

  /**
   * GET /api/at/assembly/live-status
   * AT 브레이커 라인 실시간 작업 카드 그리드 (시작시간 포함 raw row 배열)
   */
  @Get('live-status')
  @ApiOperation({ summary: 'AT 브레이커 라인 실시간 작업 카드 그리드 조회' })
  @ApiOkStandard(AtGridRowResponseDto, {
    description: 'Live status rows (raw PROC_* columns, 시작시간 포함)',
    isArray: true,
  })
  async findLiveStatus(
    @Query() query: AtFactUnitQueryDto,
  ): Promise<AtGridRowDbDto[]> {
    return this.service.findLiveStatus(query);
  }

  /**
   * GET /api/at/assembly/locations
   * AT 작업로케이션(구역) 목록
   */
  @Get('locations')
  @ApiOperation({ summary: 'AT 작업로케이션 목록 조회' })
  @ApiOkStandard(AtLocationResponseDto, {
    description: 'Work locations (ProcLocSeq ↔ 구역명)',
    isArray: true,
  })
  async findLocations(
    @Query() query: AtFactUnitQueryDto,
  ): Promise<AtLocationResponseDto[]> {
    return this.service.findLocations(query);
  }

  /**
   * GET /api/at/assembly/proc-status
   * 활성 플랜의 수량(계획/실적/완성)·진행상태 종합
   */
  @Get('proc-status')
  @ApiOperation({
    summary: 'AT 수량/진행상태 종합 조회 (활성 플랜 공정별 수량)',
  })
  @ApiOkStandard(AtProcStatusResponseDto, {
    description: 'Locations + active plans + per-proc quantities',
  })
  async findProcStatus(
    @Query() query: AtFactUnitQueryDto,
  ): Promise<AtProcStatusResponseDto> {
    return this.service.findProcStatus(query);
  }
}
