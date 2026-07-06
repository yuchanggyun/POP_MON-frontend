import { Module } from '@nestjs/common';
import { TodayGridModule } from './assembly/today-grid/today-grid.module';
import { FabricationDailyWorkModule } from './fabrication/daily-work/daily-work.module';

@Module({
  imports: [TodayGridModule, FabricationDailyWorkModule],
})
export class FeModule {}
