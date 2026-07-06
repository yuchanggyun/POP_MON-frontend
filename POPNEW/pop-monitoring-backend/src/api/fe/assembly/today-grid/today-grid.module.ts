import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { TodayGridController } from './today-grid.controller';
import { TodayGridService } from './today-grid.service';
import { TodayGridRepository } from './today-grid.repository';
import { TodayGridProcRepository } from './today-grid.proc.repository';

@Module({
  imports: [MssqlModule],
  controllers: [TodayGridController],
  providers: [
    TodayGridService,
    TodayGridProcRepository,
    {
      provide: TodayGridRepository,
      useExisting: TodayGridProcRepository,
    },
  ],
})
export class TodayGridModule {}
