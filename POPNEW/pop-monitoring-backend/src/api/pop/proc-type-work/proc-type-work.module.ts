import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { ProcTypeWorkController } from './proc-type-work.controller';
import { ProcTypeWorkService } from './proc-type-work.service';
import { ProcTypeWorkRepository } from './proc-type-work.repository';
import { ProcTypeWorkProcRepository } from './proc-type-work.proc.repository';

@Module({
  imports: [MssqlModule],
  controllers: [ProcTypeWorkController],
  providers: [
    ProcTypeWorkService,
    ProcTypeWorkProcRepository,
    {
      provide: ProcTypeWorkRepository,
      useExisting: ProcTypeWorkProcRepository,
    },
  ],
})
export class ProcTypeWorkModule {}
