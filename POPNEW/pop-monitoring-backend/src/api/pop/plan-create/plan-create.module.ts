import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { PlanCreateController } from './plan-create.controller';
import { PlanCreateRepository } from './plan-create.repository';
import { PlanCreateService } from './plan-create.service';

@Module({
  imports: [MssqlModule],
  controllers: [PlanCreateController],
  providers: [MetaCrudExecutor, PlanCreateRepository, PlanCreateService],
})
export class PlanCreateModule {}
