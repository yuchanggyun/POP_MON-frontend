import { Module } from '@nestjs/common';
import { MssqlModule } from '../../../infra/mssql/mssql.module';
import { SvcShipmentTcController } from './shipment-tc.controller';
import { SvcShipmentTcService } from './shipment-tc.service';
import { SvcShipmentTcRepository } from './shipment-tc.repository';

@Module({
  imports: [MssqlModule],
  controllers: [SvcShipmentTcController],
  providers: [SvcShipmentTcService, SvcShipmentTcRepository],
})
export class SvcShipmentTcModule {}
