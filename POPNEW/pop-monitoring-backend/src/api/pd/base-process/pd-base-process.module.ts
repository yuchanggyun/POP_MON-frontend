import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { MetaCrudExecutor } from '../../pop/meta-crud/meta-crud.executor';
import { PdBaseProcessController } from './pd-base-process.controller';
import { PdBaseProcessRepository } from './pd-base-process.repository';
import { PdBaseProcessService } from './pd-base-process.service';

@Module({
  imports: [MssqlModule],
  controllers: [PdBaseProcessController],
  providers: [MetaCrudExecutor, PdBaseProcessRepository, PdBaseProcessService],
})
export class PdBaseProcessModule {}
