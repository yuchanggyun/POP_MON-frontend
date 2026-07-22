import { Module } from '@nestjs/common';
import { AtMonitoringModule } from './assembly/monitoring/at-monitoring.module';
import { PopWorkEntryModule } from './pop-work-entry/pop-work-entry.module';
import { PopVirtWorkEntryModule } from './pop-virt-work-entry/pop-virt-work-entry.module';

@Module({
  imports: [AtMonitoringModule, PopWorkEntryModule, PopVirtWorkEntryModule],
})
export class AtModule {}
