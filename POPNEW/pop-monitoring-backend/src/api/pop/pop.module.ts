import { Module } from '@nestjs/common';
import { ProcTypeWorkModule } from './proc-type-work/proc-type-work.module';
import { PopInRateModule } from './in-rate/in-rate.module';
import { BaseLocationModule } from './base-location/base-location.module';
import { LocationProcTypeModule } from './location-proc-type/location-proc-type.module';
import { BaseProcessModule } from './base-process/base-process.module';
import { ProcTypeModule } from './proc-type/proc-type.module';
import { ProcTemplateModule } from './proc-template/proc-template.module';
import { ProcTemplatePlanModule } from './proc-template-plan/proc-template-plan.module';
import { ProcSpecModule } from './proc-spec/proc-spec.module';
import { PlanPbomLinkModule } from './plan-pbom-link/plan-pbom-link.module';
import { PlanCreateModule } from './plan-create/plan-create.module';
import { ProcErrorModule } from './proc-error/proc-error.module';
import { SpeedModule } from './speed/speed.module';
import { LeadTimeModule } from './lead-time/lead-time.module';
import { UnitProgressModule } from './unit-progress/unit-progress.module';
import { HubModule } from './meta/hub/hub.module';
import { StudioModule } from './meta/studio/studio.module';
import { PlanResultModule } from './plan-result/plan-result.module';
import { PlanResultViewModule } from './plan-result-view/plan-result-view.module';
import { DailyWorkListModule } from './daily-work-list/daily-work-list.module';
import { WorkMatoutModule } from './work-matout/work-matout.module';
import { WorkOkqtyModule } from './work-okqty/work-okqty.module';
import { StdWorktimeModule } from './std-worktime/std-worktime.module';
import { MmOutReqItemModule } from './mm-out-req-item/mm-out-req-item.module';
import { MmOutReqItemStatusModule } from './mm-out-req-item-status/mm-out-req-item-status.module';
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
    ProcSpecModule,
    PlanPbomLinkModule,
    PlanCreateModule,
    ProcErrorModule,
    SpeedModule,
    LeadTimeModule,
    UnitProgressModule,
    HubModule,
    StudioModule,
    ApplyModule,
    PlanResultModule,
    PlanResultViewModule,
    DailyWorkListModule,
    WorkMatoutModule,
    WorkOkqtyModule,
    StdWorktimeModule,
    MmOutReqItemModule,
    MmOutReqItemStatusModule,
  ],
})
export class PopModule {}
