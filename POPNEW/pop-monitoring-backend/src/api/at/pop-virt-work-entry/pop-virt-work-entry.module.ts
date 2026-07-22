import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { PopVirtWorkEntryController } from './pop-virt-work-entry.controller';
import { PopVirtWorkEntryService } from './pop-virt-work-entry.service';
import { PopVirtWorkEntryRepository } from './pop-virt-work-entry.repository';
import { PopVirtWorkEntryProcRepository } from './pop-virt-work-entry.proc.repository';
import { PopVirtPlanLinkRepository } from './pop-virt-plan-link.repository';

@Module({
  imports: [MssqlModule],
  controllers: [PopVirtWorkEntryController],
  providers: [
    PopVirtWorkEntryService,
    // 클래스 자체를 provider로 등록 — pop-virt-plan-link.repository.ts가
    // executeMapWithin(단일 트랜잭션 공유)을 위해 이 구체 클래스를 직접 주입받는다.
    PopVirtWorkEntryProcRepository,
    {
      provide: PopVirtWorkEntryRepository,
      useExisting: PopVirtWorkEntryProcRepository,
    },
    PopVirtPlanLinkRepository,
  ],
})
export class PopVirtWorkEntryModule {}
