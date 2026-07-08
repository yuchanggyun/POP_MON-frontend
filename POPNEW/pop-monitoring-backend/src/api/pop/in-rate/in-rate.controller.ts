import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiOkStandard } from 'src/common/decorators/api-ok-response.decorator';
import { PopInRateService } from './in-rate.service';
import { PopInRateQtyCacheService } from './in-rate-qty.cache.service';
import { PopInRateQueryDto } from './dto/request';
import {
  PopInRateFiltersResponseDto,
  PopInRateQuantitiesResponseDto,
  PopInRateResponseDto,
} from './dto/response';

@ApiTags('POP In-Rate')
@Controller('/api/pop/in-rate')
export class PopInRateController {
  constructor(
    private readonly service: PopInRateService,
    private readonly qtyCache: PopInRateQtyCacheService,
  ) {}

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
   * GET /api/pop/in-rate/quantities?factUnit=3&refresh=&asOf=YYYY-MM-DD
   * 공정흐름별 납품/입고/생산불출 수량 (60~90초 계산 — 캐시+백그라운드, computing 시 폴링)
   * asOf 지정 시 해당 기준일 시점의 납품/입고/불출로 컷오프 (문서 일자 <= asOf).
   */
  @Get('quantities')
  @ApiOperation({ summary: 'POP 소요자재 납품/입고/생산불출 수량 (캐시·기준일)' })
  @ApiOkStandard(PopInRateQuantitiesResponseDto, {
    description: 'status=computing 이면 10초 후 재요청',
  })
  getQuantities(
    @Query('factUnit') factUnit?: string,
    @Query('refresh') refresh?: string,
    @Query('asOf') asOf?: string,
  ): PopInRateQuantitiesResponseDto {
    const unit = Number(factUnit) > 0 ? Number(factUnit) : 3;
    const asOfYmd = this.normalizeAsOf(asOf);
    return this.qtyCache.getQuantities(unit, refresh === '1', asOfYmd);
  }

  /** 'YYYY-MM-DD' | 'YYYYMMDD' → 'YYYYMMDD', 유효하지 않으면 null(현재/최신) */
  private normalizeAsOf(raw?: string): string | null {
    if (!raw) return null;
    const ymd = raw.replace(/-/g, '').trim();
    return /^\d{8}$/.test(ymd) ? ymd : null;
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
