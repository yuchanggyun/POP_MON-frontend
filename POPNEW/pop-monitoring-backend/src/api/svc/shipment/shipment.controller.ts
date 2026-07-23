import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SvcShipmentService } from './shipment.service';

@ApiTags('SVC shipment')
@Controller('/api/svc/shipment')
export class SvcShipmentController {
  constructor(private readonly service: SvcShipmentService) {}
  @Get()
  list(@Query() query: Record<string, string>) {
    return this.service.list(query ?? {});
  }
}
