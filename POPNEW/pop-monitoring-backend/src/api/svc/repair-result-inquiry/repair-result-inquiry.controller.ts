import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SvcRepairResultInquiryService } from './repair-result-inquiry.service';

@ApiTags('SVC repair-result-inquiry')
@Controller('/api/svc/repair-result-inquiry')
export class SvcRepairResultInquiryController {
  constructor(private readonly service: SvcRepairResultInquiryService) {}
  @Get()
  list(@Query() query: Record<string, string>) {
    return this.service.list(query ?? {});
  }
}
