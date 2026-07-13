import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiOkStandard } from 'src/common/decorators/api-ok-response.decorator';
import { LeadTimeService } from './lead-time.service';
import { LeadTimeQueryDto } from './dto/request';
import { LeadTimeResponseDto } from './dto/response';

/**
 * POP 제조리드타임 분석 (주간계획 (6)) — 완성확인(ChkInfo) 기반 정밀 정의.
 * READ-ONLY. 커버리지: CP 안정 적재 / FE·AT 완성체크 미적재 (2026-07-14 실측).
 */
@ApiTags('POP Lead Time')
@Controller('/api/pop/lead-time')
export class LeadTimeController {
  constructor(private readonly service: LeadTimeService) {}

  /** 기간 내 완성 호기 리드타임 + 기종별/월별 집계 (단일 조회) */
  @Get()
  @ApiOperation({ summary: '제조리드타임 분석 (완성 호기·기종별·월별)' })
  @ApiOkStandard(LeadTimeResponseDto, {
    description: 'units + models + trend (완성일 기준 기간 필터)',
  })
  fetchAnalysis(@Query() query: LeadTimeQueryDto): Promise<LeadTimeResponseDto> {
    return this.service.fetchAnalysis(query);
  }
}
