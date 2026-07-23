import { Global, Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { MonitorController } from './monitor.controller';
import { MonitorService } from './monitor.service';
import { MonitorRepository } from './monitor.repository';
import { MonitorProcRepository } from './monitor.proc.repository';

@Global()
@Module({
  imports: [MssqlModule],
  controllers: [MonitorController],
  providers: [
    MonitorService,
    { provide: MonitorRepository, useClass: MonitorProcRepository },
  ],
  exports: [MonitorService],
})
export class MonitorModule {}
