import type {
  DetailInput,
  RawProgressRow,
  RawUnitRow,
} from './unit-progress.util';

export interface UnitsQuery {
  factUnit: number;
  /** 'YYYYMM' */
  month: string;
  modelSeq: number;
  serialNo: string;
}

export abstract class UnitProgressRepository {
  abstract fetchFactUnits(): Promise<{ FactUnit: number; FactUnitName: string }[]>;
  abstract fetchModels(factUnit: number): Promise<{ ModelSeq: number; ModelName: string }[]>;
  abstract fetchUnits(q: UnitsQuery): Promise<RawUnitRow[]>;
  abstract fetchProgress(prodPlanSeqs: number[]): Promise<RawProgressRow[]>;
  abstract fetchDetail(prodPlanSeq: number): Promise<DetailInput>;
}
