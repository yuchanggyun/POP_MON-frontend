import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import {
  assertTab2FilterRequired,
  DailyWorkListTab1QueryDto,
  DailyWorkListTab2QueryDto,
} from './dto/request';
import { DailyWorkListRepository, FactUnitRow } from './daily-work-list.repository';
import { PivotResult } from './daily-work-list.util';

@Injectable()
export class DailyWorkListService {
  constructor(
    private readonly repository: DailyWorkListRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(DailyWorkListService.name);
  }

  fetchFactUnits(): Promise<FactUnitRow[]> {
    return this.repository.fetchFactUnits();
  }

  async fetchTab1(query: DailyWorkListTab1QueryDto): Promise<PivotResult> {
    const result = await this.repository.fetchTab1(query);
    this.logger.debug(
      {
        event: 'svc.daily_work_list.tab1',
        columnCount: result.columns.length,
        rowCount: result.rows.length,
      },
      'tab1 assembled',
    );
    return result;
  }

  async fetchTab2(query: DailyWorkListTab2QueryDto): Promise<PivotResult> {
    // 게이트 ②: FactUnit 단일 필터만으로 20만 셀(브리프 F-2) — ModelSeq/SerialNo 중 1개 강제
    assertTab2FilterRequired(query);
    const result = await this.repository.fetchTab2(query);
    this.logger.debug(
      {
        event: 'svc.daily_work_list.tab2',
        columnCount: result.columns.length,
        rowCount: result.rows.length,
      },
      'tab2 assembled',
    );
    return result;
  }
}
