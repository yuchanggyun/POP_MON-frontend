import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { FabricationDailyWorkController } from './daily-work.controller';
import { FabricationDailyWorkService } from './daily-work.service';
import { FabricationDailyWorkRepository } from './daily-work.repository';
import { FabricationDailyWorkProcRepository } from './daily-work.proc.repository';

@Module({
  imports: [MssqlModule],
  controllers: [FabricationDailyWorkController],
  providers: [
    FabricationDailyWorkService,
    FabricationDailyWorkProcRepository,
    {
      provide: FabricationDailyWorkRepository,
      useExisting: FabricationDailyWorkProcRepository,
    },
  ],
})
export class FabricationDailyWorkModule {}
