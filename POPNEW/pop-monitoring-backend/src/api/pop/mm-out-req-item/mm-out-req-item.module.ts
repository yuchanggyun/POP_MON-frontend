import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { MmOutReqItemController } from './mm-out-req-item.controller';
import { MmOutReqItemService } from './mm-out-req-item.service';
import { MmOutReqItemRepository } from './mm-out-req-item.repository';
import { MmOutReqItemProcRepository } from './mm-out-req-item.proc.repository';

@Module({
  imports: [MssqlModule],
  controllers: [MmOutReqItemController],
  providers: [
    MmOutReqItemService,
    MmOutReqItemProcRepository,
    {
      provide: MmOutReqItemRepository,
      useExisting: MmOutReqItemProcRepository,
    },
  ],
})
export class MmOutReqItemModule {}
