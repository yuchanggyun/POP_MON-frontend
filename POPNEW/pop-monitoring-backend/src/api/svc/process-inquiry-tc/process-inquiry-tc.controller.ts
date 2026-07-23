import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SvcProcessInquiryTcService } from './process-inquiry-tc.service';

@ApiTags('SVC process-inquiry-tc')
@Controller('/api/svc/process-inquiry-tc')
export class SvcProcessInquiryTcController {
  constructor(private readonly service: SvcProcessInquiryTcService) {}
  @Get()
  list(@Query() query: Record<string, string>) {
    return this.service.list(query ?? {});
  }
}
