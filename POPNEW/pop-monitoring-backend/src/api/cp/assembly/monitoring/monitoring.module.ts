import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { MonitoringController } from './monitoring.controller';
import { MonitoringService } from './monitoring.service';
import { MonitoringRepository } from './monitoring.repository';
import { MonitoringProcRepository } from './monitoring.proc.repository';
import { MonitoringDirectRepository } from './monitoring.direct.repository';

@Module({
  imports: [MssqlModule],
  controllers: [MonitoringController],
  providers: [
    MonitoringService,
    MonitoringProcRepository,
    MonitoringDirectRepository,
    {
      provide: MonitoringRepository,
      useExisting: MonitoringProcRepository,
    },
  ],
})
export class MonitoringModule {}
