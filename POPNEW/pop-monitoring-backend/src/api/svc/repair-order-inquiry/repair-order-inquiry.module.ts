import { Module } from '@nestjs/common';
import { MssqlModule } from '../../../infra/mssql/mssql.module';
import { SvcRepairOrderInquiryController } from './repair-order-inquiry.controller';
import { SvcRepairOrderInquiryService } from './repair-order-inquiry.service';
import { SvcRepairOrderInquiryRepository } from './repair-order-inquiry.repository';

@Module({
  imports: [MssqlModule],
  controllers: [SvcRepairOrderInquiryController],
  providers: [SvcRepairOrderInquiryService, SvcRepairOrderInquiryRepository],
})
export class SvcRepairOrderInquiryModule {}
