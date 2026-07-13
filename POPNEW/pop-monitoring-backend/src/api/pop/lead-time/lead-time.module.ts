import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { LeadTimeController } from './lead-time.controller';
import { LeadTimeService } from './lead-time.service';
import { LeadTimeRepository } from './lead-time.repository';
import { LeadTimeDirectRepository } from './lead-time.direct.repository';

@Module({
  imports: [MssqlModule],
  controllers: [LeadTimeController],
  providers: [
    LeadTimeService,
    LeadTimeDirectRepository,
    {
      provide: LeadTimeRepository,
      useExisting: LeadTimeDirectRepository,
    },
  ],
})
export class LeadTimeModule {}
