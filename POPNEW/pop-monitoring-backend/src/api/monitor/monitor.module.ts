import { Module } from '@nestjs/common';
import { AtMonitoringModule } from '../at/assembly/monitoring/at-monitoring.module';
import { MonitorWaitingController } from './waiting/monitor-waiting.controller';
import { MonitorWaitingService } from './waiting/monitor-waiting.service';

@Module({
  imports: [AtMonitoringModule],
  controllers: [MonitorWaitingController],
  providers: [MonitorWaitingService],
})
export class MonitorModule {}
