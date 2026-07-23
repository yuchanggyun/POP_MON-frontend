import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { WorkMatoutQueryDto } from './dto/request';
import { FactUnitRow, WorkMatoutRepository } from './work-matout.repository';
import { WorkMatoutRow } from './work-matout.util';

@Injectable()
export class WorkMatoutService {
  constructor(
    private readonly repository: WorkMatoutRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(WorkMatoutService.name);
  }

  fetchFactUnits(): Promise<FactUnitRow[]> {
    return this.repository.fetchFactUnits();
  }

  async fetchRows(query: WorkMatoutQueryDto): Promise<WorkMatoutRow[]> {
    const rows = await this.repository.fetchRows(query);
    this.logger.debug(
      { event: 'svc.work_matout.rows', rowCount: rows.length },
      'rows fetched',
    );
    return rows;
  }
}
