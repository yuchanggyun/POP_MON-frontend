import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { ProcSpecController } from './proc-spec.controller';
import { ProcSpecRepository } from './proc-spec.repository';
import { ProcSpecService } from './proc-spec.service';

@Module({
  imports: [MssqlModule],
  controllers: [ProcSpecController],
  providers: [MetaCrudExecutor, ProcSpecRepository, ProcSpecService],
})
export class ProcSpecModule {}
