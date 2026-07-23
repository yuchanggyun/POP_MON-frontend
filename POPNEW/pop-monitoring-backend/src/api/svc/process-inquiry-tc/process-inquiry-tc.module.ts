import { Module } from '@nestjs/common';
import { MssqlModule } from '../../../infra/mssql/mssql.module';
import { SvcProcessInquiryTcController } from './process-inquiry-tc.controller';
import { SvcProcessInquiryTcService } from './process-inquiry-tc.service';
import { SvcProcessInquiryTcRepository } from './process-inquiry-tc.repository';

@Module({
  imports: [MssqlModule],
  controllers: [SvcProcessInquiryTcController],
  providers: [SvcProcessInquiryTcService, SvcProcessInquiryTcRepository],
})
export class SvcProcessInquiryTcModule {}
