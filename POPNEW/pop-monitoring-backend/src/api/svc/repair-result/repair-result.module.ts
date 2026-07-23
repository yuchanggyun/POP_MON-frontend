import { Module } from '@nestjs/common';
import { MssqlModule } from '../../../infra/mssql/mssql.module';
import { SvcRepairResultController } from './repair-result.controller';
import { SvcRepairResultService } from './repair-result.service';
import { SvcRepairResultRepository } from './repair-result.repository';

@Module({
  imports: [MssqlModule],
  controllers: [SvcRepairResultController],
  providers: [SvcRepairResultService, SvcRepairResultRepository],
})
export class SvcRepairResultModule {}
