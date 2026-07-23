import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SvcShipmentTcService } from './shipment-tc.service';

@ApiTags('SVC shipment-tc')
@Controller('/api/svc/shipment-tc')
export class SvcShipmentTcController {
  constructor(private readonly service: SvcShipmentTcService) {}
  @Get()
  list(@Query() query: Record<string, string>) {
    return this.service.list(query ?? {});
  }
}
