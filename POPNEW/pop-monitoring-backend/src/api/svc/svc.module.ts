import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { SvcMenuController } from './menu/svc-menu.controller';
import { SvcMenuService } from './menu/svc-menu.service';
import { SvcMenuRepository } from './menu/svc-menu.repository';
import { SvcWarrantyPeriodModule } from './warranty-period/warranty-period.module';
import { SvcShipmentModule } from './shipment/shipment.module';
import { SvcShipmentTcModule } from './shipment-tc/shipment-tc.module';
import { SvcReceptionModule } from './reception/reception.module';
import { SvcProcessModule } from './process/process.module';
import { SvcReceptionInquiryModule } from './reception-inquiry/reception-inquiry.module';
import { SvcRepairOrderInquiryModule } from './repair-order-inquiry/repair-order-inquiry.module';
import { SvcProcessInquiryModule } from './process-inquiry/process-inquiry.module';
import { SvcProcessInquiryTcModule } from './process-inquiry-tc/process-inquiry-tc.module';
import { SvcProcessCostInquiryModule } from './process-cost-inquiry/process-cost-inquiry.module';
import { SvcPartsUsageModule } from './parts-usage/parts-usage.module';
import { SvcRepairResultModule } from './repair-result/repair-result.module';
import { SvcRepairResultInquiryModule } from './repair-result-inquiry/repair-result-inquiry.module';
import { SvcLookupModule } from './lookup/lookup.module';

@Module({
  imports: [
    MssqlModule,
    SvcLookupModule,
    SvcWarrantyPeriodModule,
    SvcShipmentModule,
    SvcShipmentTcModule,
    SvcReceptionModule,
    SvcProcessModule,
    SvcReceptionInquiryModule,
    SvcRepairOrderInquiryModule,
    SvcProcessInquiryModule,
    SvcProcessInquiryTcModule,
    SvcProcessCostInquiryModule,
    SvcPartsUsageModule,
    SvcRepairResultModule,
    SvcRepairResultInquiryModule,
  ],
  controllers: [SvcMenuController],
  providers: [SvcMenuService, SvcMenuRepository],
})
export class SvcModule {}
