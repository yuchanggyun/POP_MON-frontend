import { Module } from '@nestjs/common';
import { MssqlModule } from '../../../infra/mssql/mssql.module';
import { SvcProcessCostInquiryController } from './process-cost-inquiry.controller';
import { SvcProcessCostInquiryService } from './process-cost-inquiry.service';
import { SvcProcessCostInquiryRepository } from './process-cost-inquiry.repository';

@Module({
  imports: [MssqlModule],
  controllers: [SvcProcessCostInquiryController],
  providers: [SvcProcessCostInquiryService, SvcProcessCostInquiryRepository],
})
export class SvcProcessCostInquiryModule {}
