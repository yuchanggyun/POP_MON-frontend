import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { MetaCrudExecutor } from '../../meta-crud/meta-crud.executor';
import { ProcTemplateRepository } from '../../proc-template/proc-template.repository';
import { ProcTemplateService } from '../../proc-template/proc-template.service';
import { ProcTemplatePlanRepository } from '../../proc-template-plan/proc-template-plan.repository';
import { ProcTemplatePlanService } from '../../proc-template-plan/proc-template-plan.service';
import { HubRepository } from '../hub/hub.repository';
import { TemplateVerRepository } from '../template-ver/template-ver.repository';
import { StudioController } from './studio.controller';
import { StudioService } from './studio.service';

// 화면5/6 모듈이 자체 서비스를 export하지 않는 데다(공유 hot master, 경로외 파일 수정 금지) 두 서비스 모두
// MssqlService 외 상태 의존이 없어 사이드카로 직접 provide한다(HubModule의 TemplateVerRepository 선례 동형).
@Module({
  imports: [MssqlModule],
  controllers: [StudioController],
  providers: [
    MetaCrudExecutor,
    ProcTemplateRepository,
    ProcTemplateService,
    ProcTemplatePlanRepository,
    ProcTemplatePlanService,
    HubRepository,
    TemplateVerRepository,
    StudioService,
  ],
})
export class StudioModule {}
