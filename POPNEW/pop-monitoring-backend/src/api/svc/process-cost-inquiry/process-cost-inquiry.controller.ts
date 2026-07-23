import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SvcProcessCostInquiryService } from './process-cost-inquiry.service';

@ApiTags('SVC process-cost-inquiry')
@Controller('/api/svc/process-cost-inquiry')
export class SvcProcessCostInquiryController {
  constructor(private readonly service: SvcProcessCostInquiryService) {}
  @Get()
  list(@Query() query: Record<string, string>) {
    return this.service.list(query ?? {});
  }
}
