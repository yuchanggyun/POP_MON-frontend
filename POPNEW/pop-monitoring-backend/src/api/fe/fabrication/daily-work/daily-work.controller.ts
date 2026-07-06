import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiOkStandard } from 'src/common/decorators/api-ok-response.decorator';
import { FabricationDailyWorkService } from './daily-work.service';
import { FeFabricationDailyWorkQueryDto } from './dto/request';
import { FeFabricationDailyWorkResponseDto } from './dto/response';

@ApiTags('FE Fabrication Daily Work')
@Controller('/api/fe/fabrication/daily-work')
export class FabricationDailyWorkController {
  constructor(private readonly service: FabricationDailyWorkService) {}

  /**
   * GET /api/fe/fabrication/daily-work
   * FE사업부 제관 부문 일일 작업 실적 (공정존별 카드)
   *
   * Query params:
   * - date: YYYY-MM-DD (선택, 기본 금일 — 금일 0건 시 최근 실적일 자동 폴백)
   */
  @Get()
  @ApiOperation({ summary: 'FE 제관 부문 일일 작업 실적 조회' })
  @ApiOkStandard(FeFabricationDailyWorkResponseDto, {
    description: '제관 일일 실적 (카드 + 요약)',
  })
  async findDailyWork(
    @Query() query: FeFabricationDailyWorkQueryDto,
  ): Promise<FeFabricationDailyWorkResponseDto> {
    return this.service.findDailyWork(query);
  }
}
