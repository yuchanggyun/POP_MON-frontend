import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { ProcErrorController } from './proc-error.controller';
import { ProcErrorService } from './proc-error.service';
import { ProcErrorRepository } from './proc-error.repository';
import { ProcErrorProcRepository } from './proc-error.proc.repository';

@Module({
  imports: [MssqlModule],
  controllers: [ProcErrorController],
  providers: [
    ProcErrorService,
    ProcErrorProcRepository,
    {
      provide: ProcErrorRepository,
      useExisting: ProcErrorProcRepository,
    },
  ],
})
export class ProcErrorModule {}
