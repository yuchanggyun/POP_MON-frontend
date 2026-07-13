import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { UnitProgressController } from './unit-progress.controller';
import { UnitProgressService } from './unit-progress.service';
import { UnitProgressRepository } from './unit-progress.repository';
import { UnitProgressProcRepository } from './unit-progress.proc.repository';

@Module({
  imports: [MssqlModule],
  controllers: [UnitProgressController],
  providers: [
    UnitProgressService,
    UnitProgressProcRepository,
    {
      provide: UnitProgressRepository,
      useExisting: UnitProgressProcRepository,
    },
  ],
})
export class UnitProgressModule {}
