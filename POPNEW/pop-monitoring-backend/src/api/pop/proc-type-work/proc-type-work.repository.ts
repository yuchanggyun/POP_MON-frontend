import {
  ProcTypeWorkModelsQueryDto,
  ProcTypeWorkSpecsQueryDto,
  ProcTypeWorkSummaryQueryDto,
} from './dto/request';
import { SummaryResult } from './proc-type-work.util';

export interface FactUnitRow {
  factUnit: number;
  factUnitName: string;
}

export interface SpecRow {
  specSeq: number;
  specName: string;
}

export interface ModelRow {
  modelSeq: number;
  modelName: string;
}

export abstract class ProcTypeWorkRepository {
  abstract fetchFactUnits(): Promise<FactUnitRow[]>;
  abstract fetchSpecs(query: ProcTypeWorkSpecsQueryDto): Promise<SpecRow[]>;
  abstract fetchModels(query: ProcTypeWorkModelsQueryDto): Promise<ModelRow[]>;
  abstract fetchSummary(
    query: ProcTypeWorkSummaryQueryDto,
  ): Promise<SummaryResult>;
}
