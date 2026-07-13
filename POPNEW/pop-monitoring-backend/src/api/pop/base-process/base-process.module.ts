import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { BaseProcessController } from './base-process.controller';
import { BaseProcessRepository } from './base-process.repository';
import { BaseProcessService } from './base-process.service';

@Module({
  imports: [MssqlModule],
  controllers: [BaseProcessController],
  providers: [MetaCrudExecutor, BaseProcessRepository, BaseProcessService],
})
export class BaseProcessModule {}
