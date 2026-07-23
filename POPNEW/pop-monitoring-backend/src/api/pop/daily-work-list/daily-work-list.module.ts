import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { DailyWorkListController } from './daily-work-list.controller';
import { DailyWorkListService } from './daily-work-list.service';
import { DailyWorkListRepository } from './daily-work-list.repository';
import { DailyWorkListProcRepository } from './daily-work-list.proc.repository';

/**
 * 모듈 등록(pop.module.ts imports 배열 추가)은 이 작업 범위 밖 — 별도 작업(Task 13)에서 수행.
 */
@Module({
  imports: [MssqlModule],
  controllers: [DailyWorkListController],
  providers: [
    DailyWorkListService,
    DailyWorkListProcRepository,
    {
      provide: DailyWorkListRepository,
      useExisting: DailyWorkListProcRepository,
    },
  ],
})
export class DailyWorkListModule {}
