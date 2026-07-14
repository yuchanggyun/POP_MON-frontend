import { Module } from '@nestjs/common';
import { HedDashboardModule } from './dashboard/dashboard.module';
import { HedWorkerStatusModule } from './worker-status/worker-status.module';
import { HedWipModule } from './wip/wip.module';

@Module({ imports: [HedDashboardModule, HedWorkerStatusModule, HedWipModule] })
export class HedModule {}
