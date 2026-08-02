import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { PlanPbomLinkController } from './plan-pbom-link.controller';
import { PlanPbomLinkRepository } from './plan-pbom-link.repository';
import { PlanPbomLinkService } from './plan-pbom-link.service';

@Module({
  imports: [MssqlModule],
  controllers: [PlanPbomLinkController],
  providers: [MetaCrudExecutor, PlanPbomLinkRepository, PlanPbomLinkService],
})
export class PlanPbomLinkModule {}
