import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { PlanResultController } from './plan-result.controller';
import { PlanResultService } from './plan-result.service';
import { PlanResultRepository } from './plan-result.repository';
import { PlanResultProcRepository } from './plan-result.proc.repository';

@Module({
  imports: [MssqlModule],
  controllers: [PlanResultController],
  providers: [
    PlanResultService,
    PlanResultProcRepository,
    { provide: PlanResultRepository, useExisting: PlanResultProcRepository },
  ],
})
export class PlanResultModule {}
