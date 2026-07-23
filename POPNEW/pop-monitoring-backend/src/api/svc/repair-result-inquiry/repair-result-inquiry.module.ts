import { Module } from '@nestjs/common';
import { MssqlModule } from '../../../infra/mssql/mssql.module';
import { SvcRepairResultInquiryController } from './repair-result-inquiry.controller';
import { SvcRepairResultInquiryService } from './repair-result-inquiry.service';
import { SvcRepairResultInquiryRepository } from './repair-result-inquiry.repository';

@Module({
  imports: [MssqlModule],
  controllers: [SvcRepairResultInquiryController],
  providers: [SvcRepairResultInquiryService, SvcRepairResultInquiryRepository],
})
export class SvcRepairResultInquiryModule {}
