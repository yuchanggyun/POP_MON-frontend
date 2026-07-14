import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { ProcTypeController } from './proc-type.controller';
import { ProcTypeRepository } from './proc-type.repository';
import { ProcTypeService } from './proc-type.service';

@Module({
  imports: [MssqlModule],
  controllers: [ProcTypeController],
  providers: [MetaCrudExecutor, ProcTypeRepository, ProcTypeService],
})
export class ProcTypeModule {}
