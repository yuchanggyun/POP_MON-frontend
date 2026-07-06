import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiOkStandard } from 'src/common/decorators/api-ok-response.decorator';
import { TodayGridService } from './today-grid.service';
import { FeTodayGridQueryDto } from './dto/request';
import { FeTodayGridRowResponseDto } from './dto/response';
import { FeTodayGridRowDbDto } from './dto/internal/today-grid-row.db.dto';

@ApiTags('FE Assembly Today Grid')
@Controller('/api/fe/assembly/today-grid')
export class TodayGridController {
  constructor(private readonly todayGridService: TodayGridService) {}

  /**
   * GET /api/fe/assembly/today-grid
   * FE 조립 라인 금일 작업 그리드 조회 (raw PROC_* row 배열)
   *
   * Query params:
   * - factUnit: 공장단위 (선택, 기본값: 3)
   */
  @Get()
  @ApiOperation({ summary: 'FE 조립 라인 금일 작업 그리드 조회' })
  @ApiOkStandard(FeTodayGridRowResponseDto, {
    description: 'Today grid rows (raw PROC_* columns)',
    isArray: true,
  })
  async findTodayGrid(
    @Query() query: FeTodayGridQueryDto,
  ): Promise<FeTodayGridRowDbDto[]> {
    return this.todayGridService.findTodayGrid(query);
  }
}
