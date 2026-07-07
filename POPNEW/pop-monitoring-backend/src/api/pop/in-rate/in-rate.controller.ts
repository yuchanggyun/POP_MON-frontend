import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiOkStandard } from 'src/common/decorators/api-ok-response.decorator';
import { PopInRateService } from './in-rate.service';
import { PopInRateQueryDto } from './dto/request';
import {
  PopInRateFiltersResponseDto,
  PopInRateResponseDto,
} from './dto/response';

@ApiTags('POP In-Rate')
@Controller('/api/pop/in-rate')
export class PopInRateController {
  constructor(private readonly service: PopInRateService) {}

  /**
   * GET /api/pop/in-rate
   * POP 소요자재 입고정보 조회 (FrmPDPOPInRateList_evdm / evdm_SPDPOPInRateQuery 재현)
   */
  @Get()
  @ApiOperation({ summary: 'POP 소요자재 입고정보 조회 (공정 5그룹 피벗)' })
  @ApiOkStandard(PopInRateResponseDto, {
    description: '기종·호기별 공정흐름 입고완료율/입고수량',
  })
  async findInRate(
    @Query() query: PopInRateQueryDto,
  ): Promise<PopInRateResponseDto> {
    return this.service.findInRate(query);
  }

  /**
   * GET /api/pop/in-rate/filters
   * 조회조건 콤보 (생산사업장 전체 + 데이터 존재 사양구조/기종)
   */
  @Get('filters')
  @ApiOperation({ summary: 'POP 소요자재 입고정보 조회조건 콤보' })
  @ApiOkStandard(PopInRateFiltersResponseDto, {
    description: '생산사업장/사양구조/기종 콤보 원천',
  })
  async findFilters(): Promise<PopInRateFiltersResponseDto> {
    return this.service.findFilters();
  }
}
