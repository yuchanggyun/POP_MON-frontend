import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SvcPartsUsageService } from './parts-usage.service';

@ApiTags('SVC parts-usage')
@Controller('/api/svc/parts-usage')
export class SvcPartsUsageController {
  constructor(private readonly service: SvcPartsUsageService) {}
  @Get()
  list(@Query() query: Record<string, string>) {
    return this.service.list(query ?? {});
  }
}
