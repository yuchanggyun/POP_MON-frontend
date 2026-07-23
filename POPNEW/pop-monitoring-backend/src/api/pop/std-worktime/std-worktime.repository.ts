import { StdWorktimeQueryDto } from './dto/request';
import { StdWorktimeRow } from './std-worktime.util';

export interface FactUnitRow {
  factUnit: number;
  factUnitName: string;
}

export abstract class StdWorktimeRepository {
  abstract fetchFactUnits(): Promise<FactUnitRow[]>;
  abstract fetchRows(query: StdWorktimeQueryDto): Promise<StdWorktimeRow[]>;
}
