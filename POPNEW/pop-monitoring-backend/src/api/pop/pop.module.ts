import { Module } from '@nestjs/common';
import { ProcTypeWorkModule } from './proc-type-work/proc-type-work.module';
import { PopInRateModule } from './in-rate/in-rate.module';
import { BaseLocationModule } from './base-location/base-location.module';
import { LocationProcTypeModule } from './location-proc-type/location-proc-type.module';
import { BaseProcessModule } from './base-process/base-process.module';
import { ProcTypeModule } from './proc-type/proc-type.module';
import { ProcTemplateModule } from './proc-template/proc-template.module';
import { ProcTemplatePlanModule } from './proc-template-plan/proc-template-plan.module';
import { ProcErrorModule } from './proc-error/proc-error.module';
import { SpeedModule } from './speed/speed.module';
import { LeadTimeModule } from './lead-time/lead-time.module';
import { UnitProgressModule } from './unit-progress/unit-progress.module';
import { HubModule } from './meta/hub/hub.module';
import { StudioModule } from './meta/studio/studio.module';
import { ApplyModule } from './meta/apply/apply.module';

@Module({
  imports: [
    ProcTypeWorkModule,
    PopInRateModule,
    BaseLocationModule,
    LocationProcTypeModule,
    BaseProcessModule,
    ProcTypeModule,
    ProcTemplateModule,
    ProcTemplatePlanModule,
    ProcErrorModule,
    SpeedModule,
    LeadTimeModule,
    UnitProgressModule,
    HubModule,
    StudioModule,
    ApplyModule,
  ],
})
export class PopModule {}
