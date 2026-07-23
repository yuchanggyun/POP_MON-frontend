import { Module } from '@nestjs/common';
import { MssqlModule } from '../../../infra/mssql/mssql.module';
import { SvcReceptionInquiryController } from './reception-inquiry.controller';
import { SvcReceptionInquiryService } from './reception-inquiry.service';
import { SvcReceptionInquiryRepository } from './reception-inquiry.repository';

@Module({
  imports: [MssqlModule],
  controllers: [SvcReceptionInquiryController],
  providers: [SvcReceptionInquiryService, SvcReceptionInquiryRepository],
})
export class SvcReceptionInquiryModule {}
