import { Module } from '@nestjs/common';
import { AtMonitoringModule } from './assembly/monitoring/at-monitoring.module';
import { PopWorkEntryModule } from './pop-work-entry/pop-work-entry.module';

@Module({
  imports: [AtMonitoringModule, PopWorkEntryModule],
})
export class AtModule {}
