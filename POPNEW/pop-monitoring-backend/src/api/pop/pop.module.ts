import { Module } from '@nestjs/common';
import { ProcTypeWorkModule } from './proc-type-work/proc-type-work.module';
import { PopInRateModule } from './in-rate/in-rate.module';
import { BaseLocationModule } from './base-location/base-location.module';
import { LocationProcTypeModule } from './location-proc-type/location-proc-type.module';
import { BaseProcessModule } from './base-process/base-process.module';

@Module({
  imports: [
    ProcTypeWorkModule,
    PopInRateModule,
    BaseLocationModule,
    LocationProcTypeModule,
    BaseProcessModule,
  ],
})
export class PopModule {}
