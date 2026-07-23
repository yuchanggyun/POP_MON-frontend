import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SvcShipmentService } from './shipment.service';
import { ShipmentQueryDto } from './dto/request';

/** 제품출하내역 (원화면 FrmSLInvoiceItemInfo2_evdm, PgmSeq 2002618) — 조회 전용. */
@ApiTags('SVC shipment')
@Controller('/api/svc/shipment')
export class SvcShipmentController {
  constructor(private readonly service: SvcShipmentService) {}

  @Get()
  @ApiOperation({ summary: '제품출하내역 조회 (조회 전용)' })
  list(@Query() query: ShipmentQueryDto) {
    return this.service.list(query);
  }
}
