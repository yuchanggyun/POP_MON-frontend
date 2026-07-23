import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SvcProcessInquiryService } from './process-inquiry.service';

@ApiTags('SVC process-inquiry')
@Controller('/api/svc/process-inquiry')
export class SvcProcessInquiryController {
  constructor(private readonly service: SvcProcessInquiryService) {}
  @Get()
  list(@Query() query: Record<string, string>) {
    return this.service.list(query ?? {});
  }
}
