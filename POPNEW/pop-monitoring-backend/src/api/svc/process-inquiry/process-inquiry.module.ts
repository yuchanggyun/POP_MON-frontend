import { Module } from '@nestjs/common';
import { MssqlModule } from '../../../infra/mssql/mssql.module';
import { SvcProcessInquiryController } from './process-inquiry.controller';
import { SvcProcessInquiryService } from './process-inquiry.service';
import { SvcProcessInquiryRepository } from './process-inquiry.repository';

@Module({
  imports: [MssqlModule],
  controllers: [SvcProcessInquiryController],
  providers: [SvcProcessInquiryService, SvcProcessInquiryRepository],
})
export class SvcProcessInquiryModule {}
