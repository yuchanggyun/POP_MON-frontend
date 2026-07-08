import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ItemClassesQueryDto, WarehousesQueryDto, WhStockQueryDto } from './dto/request/wh-stock.query.dto';
import { WhStockService } from './wh-stock.service';

/** 카테고리별 창고재고조회 (FrmLGWHStockList 1491 재현, 설계 §5.2) — 전부 READ-ONLY */
@ApiTags('Parts WH Stock')
@Controller('/api/parts/wh-stock')
export class WhStockController {
  constructor(private readonly service: WhStockService) {}

  @Get('/biz-units') @ApiOperation({ summary: '사업부문 콤보' })
  fetchBizUnits() { return this.service.fetchBizUnits(); }

  @Get('/wh-kinds') @ApiOperation({ summary: '창고구분 콤보 (SMinor 8002)' })
  fetchWhKinds() { return this.service.fetchWhKinds(); }

  @Get('/warehouses') @ApiOperation({ summary: '창고 콤보 (사업부문 필터)' })
  fetchWarehouses(@Query() q: WarehousesQueryDto) { return this.service.fetchWarehouses(q); }

  @Get('/item-assets') @ApiOperation({ summary: '품목자산분류 콤보' })
  fetchItemAssets() { return this.service.fetchItemAssets(); }

  @Get('/item-classes') @ApiOperation({ summary: '품목대/중/소분류 콤보 (연동)' })
  fetchItemClasses(@Query() q: ItemClassesQueryDto) { return this.service.fetchItemClasses(q); }

  @Get('/query') @ApiOperation({ summary: '재고 조회 — _WEB SP 4결과셋' })
  fetchStock(@Query() q: WhStockQueryDto) { return this.service.fetchStock(q); }
}
