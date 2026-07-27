import { Module } from '@nestjs/common';
import { MssqlModule } from '../../../infra/mssql/mssql.module';
import { SvcWarrantyPeriodController } from './warranty-period.controller';
import { SvcWarrantyPeriodService } from './warranty-period.service';
import { SvcWarrantyPeriodRepository } from './warranty-period.repository';
import { WarrantyWriteRepository } from './warranty-period.write.repository';

@Module({
  imports: [MssqlModule],
  controllers: [SvcWarrantyPeriodController],
  providers: [SvcWarrantyPeriodService, SvcWarrantyPeriodRepository, WarrantyWriteRepository],
})
export class SvcWarrantyPeriodModule {}
