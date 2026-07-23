import { WorkMatoutQueryDto } from './dto/request';
import { WorkMatoutRow } from './work-matout.util';

export interface FactUnitRow {
  factUnit: number;
  factUnitName: string;
}

export abstract class WorkMatoutRepository {
  abstract fetchRows(query: WorkMatoutQueryDto): Promise<WorkMatoutRow[]>;
  abstract fetchFactUnits(): Promise<FactUnitRow[]>;
}
