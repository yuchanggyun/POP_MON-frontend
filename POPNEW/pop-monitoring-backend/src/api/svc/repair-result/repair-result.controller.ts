import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SvcRepairResultService } from './repair-result.service';

@ApiTags('SVC repair-result')
@Controller('/api/svc/repair-result')
export class SvcRepairResultController {
  constructor(private readonly service: SvcRepairResultService) {}
  @Get()
  list(@Query() query: Record<string, string>) {
    return this.service.list(query ?? {});
  }
}
