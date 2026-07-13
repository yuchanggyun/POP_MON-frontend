import { Module } from '@nestjs/common';
import { HedDashboardModule } from './dashboard/dashboard.module';

@Module({ imports: [HedDashboardModule] })
export class HedModule {}
