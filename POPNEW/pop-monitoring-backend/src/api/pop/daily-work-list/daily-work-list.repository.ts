import {
  DailyWorkListTab1QueryDto,
  DailyWorkListTab2QueryDto,
} from './dto/request';
import { PivotResult } from './daily-work-list.util';

export interface FactUnitRow {
  factUnit: number;
  factUnitName: string;
}

export abstract class DailyWorkListRepository {
  abstract fetchFactUnits(): Promise<FactUnitRow[]>;
  abstract fetchTab1(query: DailyWorkListTab1QueryDto): Promise<PivotResult>;
  abstract fetchTab2(query: DailyWorkListTab2QueryDto): Promise<PivotResult>;
}
