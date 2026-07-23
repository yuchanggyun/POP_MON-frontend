import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { WorkOkqtyController } from './work-okqty.controller';
import { WorkOkqtyService } from './work-okqty.service';
import { WorkOkqtyRepository } from './work-okqty.repository';
import { WorkOkqtyProcRepository } from './work-okqty.proc.repository';

@Module({
  imports: [MssqlModule],
  controllers: [WorkOkqtyController],
  providers: [
    WorkOkqtyService,
    WorkOkqtyProcRepository,
    { provide: WorkOkqtyRepository, useExisting: WorkOkqtyProcRepository },
  ],
})
export class WorkOkqtyModule {}
