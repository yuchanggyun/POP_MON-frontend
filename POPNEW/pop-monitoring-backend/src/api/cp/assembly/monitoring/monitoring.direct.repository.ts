import { Injectable, NotImplementedException } from '@nestjs/common';
import { MonitoringRepository } from './monitoring.repository';
import {
  MonitoringDailyQueryDto,
  MonitoringProcessesQueryDto,
  MonitoringQueryWithFactUnit,
  MonitoringRealtimeQueryDto,
  MonitoringUnitDetailQueryWithDefaults,
  MonitoringUnitListQueryWithDefaults,
  MonitoringUnitResolveQueryWithDefaults,
} from './dto/request';
import { MonitoringProcColumnRowDbDto } from './dto/internal/proc-column-row.db.dto';
import { MonitoringUnitProcessStatusDbDto } from './dto/internal/unit-process-status.db.dto';
import { MonitoringUnitDetailDbDto } from './dto/internal/unit-detail.db.dto';
import { MonitoringUnitListResponseDto } from './dto/response/unit-list.response.dto';
import { MonitoringUnitResolveResponseDto } from './dto/response/unit-resolve.response.dto';

@Injectable()
export class MonitoringDirectRepository extends MonitoringRepository {
  findRealtimeData(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _req: MonitoringQueryWithFactUnit<MonitoringRealtimeQueryDto>,
  ): Promise<MonitoringProcColumnRowDbDto[]> {
    throw new NotImplementedException('Direct query not implemented');
  }

  findDailyData(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _req: MonitoringQueryWithFactUnit<MonitoringDailyQueryDto>,
  ): Promise<MonitoringProcColumnRowDbDto[]> {
    throw new NotImplementedException('Direct query not implemented');
  }

  findProcesses(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _req: MonitoringQueryWithFactUnit<MonitoringProcessesQueryDto>,
  ): Promise<MonitoringUnitProcessStatusDbDto[]> {
    throw new NotImplementedException('Direct query not implemented');
  }

  findWaitingProcesses(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _req: MonitoringQueryWithFactUnit<MonitoringProcessesQueryDto>,
  ): Promise<MonitoringUnitProcessStatusDbDto[]> {
    throw new NotImplementedException('Direct query not implemented');
  }

  findUnitList(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _req: MonitoringUnitListQueryWithDefaults,
  ): Promise<MonitoringUnitListResponseDto[]> {
    throw new NotImplementedException('Direct query not implemented');
  }

  findUnitDetail(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _req: MonitoringUnitDetailQueryWithDefaults,
  ): Promise<MonitoringUnitDetailDbDto[]> {
    throw new NotImplementedException('Direct query not implemented');
  }

  findUnitKey(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _req: MonitoringUnitResolveQueryWithDefaults,
  ): Promise<MonitoringUnitResolveResponseDto | null> {
    throw new NotImplementedException('Direct query not implemented');
  }
}
