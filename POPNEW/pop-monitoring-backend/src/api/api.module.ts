import { Module } from '@nestjs/common';
import { CpModule } from './cp/cp.module';
import { FeModule } from './fe/fe.module';
import { AtModule } from './at/at.module';

@Module({
  imports: [CpModule, FeModule, AtModule],
})
export class ApiModule {}
