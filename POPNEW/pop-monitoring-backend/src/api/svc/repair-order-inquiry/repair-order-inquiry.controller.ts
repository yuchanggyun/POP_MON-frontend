import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SvcRepairOrderInquiryService } from './repair-order-inquiry.service';

@ApiTags('SVC repair-order-inquiry')
@Controller('/api/svc/repair-order-inquiry')
export class SvcRepairOrderInquiryController {
  constructor(private readonly service: SvcRepairOrderInquiryService) {}
  @Get()
  list(@Query() query: Record<string, string>) {
    return this.service.list(query ?? {});
  }
}
