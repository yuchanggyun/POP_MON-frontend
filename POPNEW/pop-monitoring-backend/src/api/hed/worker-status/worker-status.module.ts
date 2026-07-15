import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { HedWorkerStatusController } from './worker-status.controller';
import { HedWorkerStatusRepository } from './worker-status.repository';
import { HedWorkerStatusService } from './worker-status.service';
import { HedTimeGapRepository } from './time-gap.repository';
import { HedTimeGapService } from './time-gap.service';

@Module({
  imports: [MssqlModule],
  controllers: [HedWorkerStatusController],
  providers: [
    HedWorkerStatusRepository,
    HedWorkerStatusService,
    HedTimeGapRepository,
    HedTimeGapService,
  ],
})
export class HedWorkerStatusModule {}
