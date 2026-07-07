import { Module } from '@nestjs/common';
import { CpModule } from './cp/cp.module';
import { FeModule } from './fe/fe.module';
import { AtModule } from './at/at.module';
import { PopModule } from './pop/pop.module';

@Module({
  imports: [CpModule, FeModule, AtModule, PopModule],
})
export class ApiModule {}
