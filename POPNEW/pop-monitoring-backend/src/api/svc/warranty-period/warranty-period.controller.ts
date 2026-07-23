import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SvcWarrantyPeriodService } from './warranty-period.service';

@ApiTags('SVC warranty-period')
@Controller('/api/svc/warranty-period')
export class SvcWarrantyPeriodController {
  constructor(private readonly service: SvcWarrantyPeriodService) {}
  @Get()
  list(@Query() query: Record<string, string>) {
    return this.service.list(query ?? {});
  }
}
