import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { HedDashboardController } from './dashboard.controller';
import { HedDashboardRepository } from './dashboard.repository';
import { HedDashboardService } from './dashboard.service';
import { HedAtDashboardRepository } from './dashboard-at.repository';
import { HedAtDashboardService } from './dashboard-at.service';

@Module({
  imports: [MssqlModule],
  controllers: [HedDashboardController],
  providers: [
    HedDashboardRepository,
    HedDashboardService,
    HedAtDashboardRepository,
    HedAtDashboardService,
  ],
})
export class HedDashboardModule {}
