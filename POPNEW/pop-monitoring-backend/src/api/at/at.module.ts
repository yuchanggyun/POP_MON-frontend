import { Module } from '@nestjs/common';
import { AtMonitoringModule } from './assembly/monitoring/at-monitoring.module';

@Module({
  imports: [AtMonitoringModule],
})
export class AtModule {}
