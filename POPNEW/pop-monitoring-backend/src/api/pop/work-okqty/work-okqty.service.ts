import { Injectable } from '@nestjs/common';
import { WorkOkqtyQueryDto } from './dto/request';
import {
  WorkOkqtyFactUnitRow,
  WorkOkqtyRepository,
  WorkOkqtyRow,
} from './work-okqty.repository';

@Injectable()
export class WorkOkqtyService {
  constructor(private readonly repository: WorkOkqtyRepository) {}

  fetchRows(query: WorkOkqtyQueryDto): Promise<WorkOkqtyRow[]> {
    return this.repository.fetchRows(query);
  }

  fetchFactUnits(): Promise<WorkOkqtyFactUnitRow[]> {
    return this.repository.fetchFactUnits();
  }
}
