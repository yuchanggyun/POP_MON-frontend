import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { MetaCrudExecutor } from '../../pop/meta-crud/meta-crud.executor';
import { PdProcTypeController } from './pd-proc-type.controller';
import { PdProcTypeService } from './pd-proc-type.service';

@Module({
  imports: [MssqlModule],
  controllers: [PdProcTypeController],
  providers: [MetaCrudExecutor, PdProcTypeService],
})
export class PdProcTypeModule {}
