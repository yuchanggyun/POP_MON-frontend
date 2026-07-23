import { Module } from '@nestjs/common';
import { MssqlModule } from '../../../infra/mssql/mssql.module';
import { SvcPartsUsageController } from './parts-usage.controller';
import { SvcPartsUsageService } from './parts-usage.service';
import { SvcPartsUsageRepository } from './parts-usage.repository';

@Module({
  imports: [MssqlModule],
  controllers: [SvcPartsUsageController],
  providers: [SvcPartsUsageService, SvcPartsUsageRepository],
})
export class SvcPartsUsageModule {}
