import { Module } from '@nestjs/common';
import { ProcTypeWorkModule } from './proc-type-work/proc-type-work.module';
import { PopInRateModule } from './in-rate/in-rate.module';

@Module({
  imports: [ProcTypeWorkModule, PopInRateModule],
})
export class PopModule {}
