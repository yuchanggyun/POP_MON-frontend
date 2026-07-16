import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { ProcTemplateController } from './proc-template.controller';
import { ProcTemplateRepository } from './proc-template.repository';
import { ProcTemplateService } from './proc-template.service';

@Module({
  imports: [MssqlModule],
  controllers: [ProcTemplateController],
  providers: [MetaCrudExecutor, ProcTemplateRepository, ProcTemplateService],
})
export class ProcTemplateModule {}
