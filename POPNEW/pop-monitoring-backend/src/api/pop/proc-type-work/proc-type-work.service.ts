import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import {
  ProcTypeWorkModelsQueryDto,
  ProcTypeWorkSpecsQueryDto,
  ProcTypeWorkSummaryQueryDto,
} from './dto/request';
import {
  FactUnitRow,
  ModelRow,
  ProcTypeWorkRepository,
  SpecRow,
} from './proc-type-work.repository';
import { SummaryResult } from './proc-type-work.util';

@Injectable()
export class ProcTypeWorkService {
  constructor(
    private readonly repository: ProcTypeWorkRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ProcTypeWorkService.name);
  }

  fetchFactUnits(): Promise<FactUnitRow[]> {
    return this.repository.fetchFactUnits();
  }

  fetchSpecs(query: ProcTypeWorkSpecsQueryDto): Promise<SpecRow[]> {
    return this.repository.fetchSpecs(query);
  }

  fetchModels(query: ProcTypeWorkModelsQueryDto): Promise<ModelRow[]> {
    return this.repository.fetchModels(query);
  }

  async fetchSummary(
    query: ProcTypeWorkSummaryQueryDto,
  ): Promise<SummaryResult> {
    const result = await this.repository.fetchSummary(query);
    this.logger.debug(
      {
        event: 'svc.proc_type_work.summary',
        columnCount: result.columns.length,
        rowCount: result.rows.length,
      },
      'summary assembled',
    );
    return result;
  }
}
