import { Module } from '@nestjs/common';
import { ProcTypeWorkModule } from './proc-type-work/proc-type-work.module';
import { PopInRateModule } from './in-rate/in-rate.module';
import { BaseLocationModule } from './base-location/base-location.module';

@Module({
  imports: [ProcTypeWorkModule, PopInRateModule, BaseLocationModule],
})
export class PopModule {}
