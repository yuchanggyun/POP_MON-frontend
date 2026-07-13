import { Module } from '@nestjs/common';
import { CpModule } from './cp/cp.module';
import { FeModule } from './fe/fe.module';
import { AtModule } from './at/at.module';
import { PopModule } from './pop/pop.module';
import { PartsModule } from './parts/parts.module';
import { AdminModule } from './admin/admin.module';
import { HedModule } from './hed/hed.module';

@Module({
  imports: [CpModule, FeModule, AtModule, PopModule, PartsModule, AdminModule, HedModule],
})
export class ApiModule {}
