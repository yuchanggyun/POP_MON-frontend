import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { ProcTemplatePlanController } from './proc-template-plan.controller';
import { ProcTemplatePlanRepository } from './proc-template-plan.repository';
import { ProcTemplatePlanService } from './proc-template-plan.service';

@Module({
  imports: [MssqlModule],
  controllers: [ProcTemplatePlanController],
  providers: [MetaCrudExecutor, ProcTemplatePlanRepository, ProcTemplatePlanService],
})
export class ProcTemplatePlanModule {}
