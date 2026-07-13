import { Module } from '@nestjs/common';
import { HedDashboardModule } from './dashboard/dashboard.module';
import { HedWorkerStatusModule } from './worker-status/worker-status.module';

@Module({ imports: [HedDashboardModule, HedWorkerStatusModule] })
export class HedModule {}
