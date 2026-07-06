import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { TodayGridRepository } from './today-grid.repository';
import {
  FeTodayGridQueryDto,
  FeTodayGridQueryWithFactUnit,
} from './dto/request';
import { FeTodayGridRowDbDto } from './dto/internal/today-grid-row.db.dto';

@Injectable()
export class TodayGridService {
  private readonly defaultFactUnit = 3;

  constructor(
    private readonly repository: TodayGridRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(TodayGridService.name);
  }

  /**
   * FE 조립 라인 금일 작업 그리드 조회
   * 구버전 /api/today-grid와 동일하게 raw row 배열을 그대로 반환
   * (공정명 기준 그룹핑은 프론트에서 수행 — 컬럼≠공정 1:1)
   */
  async findTodayGrid(
    query: FeTodayGridQueryDto,
  ): Promise<FeTodayGridRowDbDto[]> {
    const normalizedQuery = this.applyDefaults(query);
    const rows = await this.repository.findTodayGrid(normalizedQuery);

    this.logger.debug(
      {
        event: 'svc.today_grid.rows',
        operation: 'fe_today_grid',
        rowCount: rows.length,
      },
      'today grid rows',
    );

    return rows;
  }

  private applyDefaults(
    query: FeTodayGridQueryDto,
  ): FeTodayGridQueryWithFactUnit {
    return {
      ...query,
      factUnit: query.factUnit ?? this.defaultFactUnit,
    };
  }
}
