import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiOkStandard } from 'src/common/decorators/api-ok-response.decorator';
import { MonitorWaitingService } from './monitor-waiting.service';
import { MonitorWaitingQueryDto } from './dto/monitor-waiting.query.dto';
import { MonitorWaitingResponseDto } from './dto/monitor-waiting.response.dto';

@ApiTags('Monitor Waiting')
@Controller('/api/monitor')
export class MonitorWaitingController {
  constructor(private readonly service: MonitorWaitingService) {}

  /**
   * GET /api/monitor/waiting?factUnit={2|3|4}
   * 공정별 작업대기 현황 (사업부 공용 — 위치+대기 카드+이월 요약)
   */
  @Get('waiting')
  @ApiOperation({ summary: '공정별 작업대기 현황 조회 (CP/FE/AT 공용)' })
  @ApiOkStandard(MonitorWaitingResponseDto, {
    description: 'Locations(부문 매핑) + waiting cards + carryover 요약',
  })
  async findWaiting(
    @Query() query: MonitorWaitingQueryDto,
  ): Promise<MonitorWaitingResponseDto> {
    return this.service.findWaiting(query.factUnit);
  }
}
