import { Module } from '@nestjs/common';
import { ProcTypeWorkModule } from './proc-type-work/proc-type-work.module';

@Module({
  imports: [ProcTypeWorkModule],
})
export class PopModule {}
