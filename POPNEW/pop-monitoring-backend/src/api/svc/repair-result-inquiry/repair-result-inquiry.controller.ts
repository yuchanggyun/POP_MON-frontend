import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SvcRepairResultInquiryService } from './repair-result-inquiry.service';
import { RepairResultInquiryQueryDto } from './dto/request';

@ApiTags('SVC repair-result-inquiry')
@Controller('/api/svc/repair-result-inquiry')
export class SvcRepairResultInquiryController {
  constructor(private readonly service: SvcRepairResultInquiryService) {}
  @Get()
  @ApiOperation({ summary: '서비스정비처리결과조회 (조회 전용)' })
  list(@Query() query: RepairResultInquiryQueryDto) {
    return this.service.list(query);
  }
}
