import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SvcReceptionInquiryService } from './reception-inquiry.service';

@ApiTags('SVC reception-inquiry')
@Controller('/api/svc/reception-inquiry')
export class SvcReceptionInquiryController {
  constructor(private readonly service: SvcReceptionInquiryService) {}
  @Get()
  list(@Query() query: Record<string, string>) {
    return this.service.list(query ?? {});
  }
}
