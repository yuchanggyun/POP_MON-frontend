import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { MmOutReqItemStatusController } from './mm-out-req-item-status.controller';
import { MmOutReqItemStatusService } from './mm-out-req-item-status.service';
import { MmOutReqItemStatusRepository } from './mm-out-req-item-status.repository';
import { MmOutReqItemStatusProcRepository } from './mm-out-req-item-status.proc.repository';

@Module({
  imports: [MssqlModule],
  controllers: [MmOutReqItemStatusController],
  providers: [
    MmOutReqItemStatusService,
    MmOutReqItemStatusProcRepository,
    {
      provide: MmOutReqItemStatusRepository,
      useExisting: MmOutReqItemStatusProcRepository,
    },
  ],
})
export class MmOutReqItemStatusModule {}
