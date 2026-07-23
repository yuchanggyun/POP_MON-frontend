import { Module } from '@nestjs/common';
import { MssqlModule } from '../../../infra/mssql/mssql.module';
import { SvcShipmentController } from './shipment.controller';
import { SvcShipmentService } from './shipment.service';
import { SvcShipmentRepository } from './shipment.repository';

@Module({
  imports: [MssqlModule],
  controllers: [SvcShipmentController],
  providers: [SvcShipmentService, SvcShipmentRepository],
})
export class SvcShipmentModule {}
