import { Module } from '@nestjs/common';
import { CpModule } from './cp/cp.module';
import { FeModule } from './fe/fe.module';
import { AtModule } from './at/at.module';
import { PopModule } from './pop/pop.module';
import { PdModule } from './pd/pd.module';
import { PartsModule } from './parts/parts.module';
import { AdminModule } from './admin/admin.module';
import { HedModule } from './hed/hed.module';
import { MonitorModule } from './monitor/monitor.module';
import { AuthModule } from './auth/auth.module';
import { SvcModule } from './svc/svc.module';
import { OutsrcModule } from './outsrc/outsrc.module';

@Module({
  imports: [CpModule, FeModule, AtModule, PopModule, PdModule, PartsModule, AdminModule, HedModule, MonitorModule, AuthModule, SvcModule, OutsrcModule],
})
export class ApiModule {}
