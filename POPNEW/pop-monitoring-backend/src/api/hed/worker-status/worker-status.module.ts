import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { HedWorkerStatusController } from './worker-status.controller';
import { HedWorkerStatusRepository } from './worker-status.repository';
import { HedWorkerStatusService } from './worker-status.service';

@Module({
  imports: [MssqlModule],
  controllers: [HedWorkerStatusController],
  providers: [HedWorkerStatusRepository, HedWorkerStatusService],
})
export class HedWorkerStatusModule {}
