import { Injectable } from '@nestjs/common';
import { PlanResultAuxRowsQueryDto, PlanResultRowsQueryDto, assertDateRange } from './dto/request';
import {
  PlanResultAuxRow,
  PlanResultFactUnitRow,
  PlanResultRepository,
  PlanResultRow,
} from './plan-result.repository';

@Injectable()
export class PlanResultService {
  constructor(private readonly repository: PlanResultRepository) {}

  fetchFactUnits(): Promise<PlanResultFactUnitRow[]> {
    return this.repository.fetchFactUnits();
  }

  fetchRows(query: PlanResultRowsQueryDto): Promise<PlanResultRow[]> {
    if (query.srtDate && query.endDate) {
      assertDateRange(query.srtDate, query.endDate);
    }
    return this.repository.fetchRows(query);
  }

  fetchAuxRows(query: PlanResultAuxRowsQueryDto): Promise<PlanResultAuxRow[]> {
    assertDateRange(query.srtDate, query.endDate);
    return this.repository.fetchAuxRows(query);
  }
}
