import { Module } from '@nestjs/common';
import { MssqlModule } from '../../../infra/mssql/mssql.module';
import { SvcRepairResultController } from './repair-result.controller';
import { SvcRepairResultService } from './repair-result.service';
import { SvcRepairResultRepository } from './repair-result.repository';
import { RepairResultWriteRepository } from './repair-result.write.repository';

@Module({
  imports: [MssqlModule],
  controllers: [SvcRepairResultController],
  providers: [SvcRepairResultService, SvcRepairResultRepository, RepairResultWriteRepository],
})
export class SvcRepairResultModule {}
