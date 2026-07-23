import { Module } from '@nestjs/common';
import { MssqlModule } from '../../../infra/mssql/mssql.module';
import { SvcWarrantyPeriodController } from './warranty-period.controller';
import { SvcWarrantyPeriodService } from './warranty-period.service';
import { SvcWarrantyPeriodRepository } from './warranty-period.repository';

@Module({
  imports: [MssqlModule],
  controllers: [SvcWarrantyPeriodController],
  providers: [SvcWarrantyPeriodService, SvcWarrantyPeriodRepository],
})
export class SvcWarrantyPeriodModule {}
