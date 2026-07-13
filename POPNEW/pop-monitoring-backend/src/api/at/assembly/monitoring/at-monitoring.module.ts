import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { AtMonitoringController } from './at-monitoring.controller';
import { AtMonitoringService } from './at-monitoring.service';
import { AtMonitoringRepository } from './at-monitoring.repository';
import { AtMonitoringProcRepository } from './at-monitoring.proc.repository';

@Module({
  imports: [MssqlModule],
  controllers: [AtMonitoringController],
  providers: [
    AtMonitoringService,
    AtMonitoringProcRepository,
    {
      provide: AtMonitoringRepository,
      useExisting: AtMonitoringProcRepository,
    },
  ],
  exports: [AtMonitoringService, AtMonitoringRepository],
})
export class AtMonitoringModule {}
