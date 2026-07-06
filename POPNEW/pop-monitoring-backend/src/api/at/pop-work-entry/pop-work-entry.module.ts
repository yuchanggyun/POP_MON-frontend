import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { PopWorkEntryController } from './pop-work-entry.controller';
import { PopWorkEntryService } from './pop-work-entry.service';
import { PopWorkEntryRepository } from './pop-work-entry.repository';
import { PopWorkEntryProcRepository } from './pop-work-entry.proc.repository';

@Module({
  imports: [MssqlModule],
  controllers: [PopWorkEntryController],
  providers: [
    PopWorkEntryService,
    PopWorkEntryProcRepository,
    {
      provide: PopWorkEntryRepository,
      useExisting: PopWorkEntryProcRepository,
    },
  ],
})
export class PopWorkEntryModule {}
