import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { PlanResultViewController } from './plan-result-view.controller';
import { PlanResultViewRepository } from './plan-result-view.repository';
import { PlanResultViewService } from './plan-result-view.service';

@Module({
  imports: [MssqlModule],
  controllers: [PlanResultViewController],
  providers: [MetaCrudExecutor, PlanResultViewRepository, PlanResultViewService],
})
export class PlanResultViewModule {}
