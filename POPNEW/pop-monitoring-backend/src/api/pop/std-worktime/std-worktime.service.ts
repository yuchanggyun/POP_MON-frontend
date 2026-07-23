import { Injectable } from '@nestjs/common';
import { StdWorktimeQueryDto } from './dto/request';
import {
  FactUnitRow,
  StdWorktimeRepository,
} from './std-worktime.repository';
import { StdWorktimeRow } from './std-worktime.util';

@Injectable()
export class StdWorktimeService {
  constructor(private readonly repository: StdWorktimeRepository) {}

  fetchFactUnits(): Promise<FactUnitRow[]> {
    return this.repository.fetchFactUnits();
  }

  fetchRows(query: StdWorktimeQueryDto): Promise<StdWorktimeRow[]> {
    return this.repository.fetchRows(query);
  }
}
