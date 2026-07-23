import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { StdWorktimeController } from './std-worktime.controller';
import { StdWorktimeService } from './std-worktime.service';
import { StdWorktimeRepository } from './std-worktime.repository';
import { StdWorktimeProcRepository } from './std-worktime.proc.repository';

@Module({
  imports: [MssqlModule],
  controllers: [StdWorktimeController],
  providers: [
    StdWorktimeService,
    StdWorktimeProcRepository,
    { provide: StdWorktimeRepository, useExisting: StdWorktimeProcRepository },
  ],
})
export class StdWorktimeModule {}
