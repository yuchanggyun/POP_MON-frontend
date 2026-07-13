import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { HedDashboardController } from './dashboard.controller';
import { HedDashboardRepository } from './dashboard.repository';
import { HedDashboardService } from './dashboard.service';

@Module({
  imports: [MssqlModule],
  controllers: [HedDashboardController],
  providers: [HedDashboardRepository, HedDashboardService],
})
export class HedDashboardModule {}
