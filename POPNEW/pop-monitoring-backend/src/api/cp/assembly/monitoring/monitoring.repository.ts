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

export abstract class MonitoringRepository {
  abstract findRealtimeData(
    req: MonitoringQueryWithFactUnit<MonitoringRealtimeQueryDto>,
  ): Promise<MonitoringProcColumnRowDbDto[]>;

  abstract findDailyData(
    req: MonitoringQueryWithFactUnit<MonitoringDailyQueryDto>,
  ): Promise<MonitoringProcColumnRowDbDto[]>;

  abstract findProcesses(
    req: MonitoringQueryWithFactUnit<MonitoringProcessesQueryDto>,
  ): Promise<MonitoringUnitProcessStatusDbDto[]>;

  abstract findWaitingProcesses(
    req: MonitoringQueryWithFactUnit<MonitoringProcessesQueryDto>,
  ): Promise<MonitoringUnitProcessStatusDbDto[]>;

  abstract findUnitList(
    req: MonitoringUnitListQueryWithDefaults,
  ): Promise<MonitoringUnitListResponseDto[]>;

  abstract findUnitDetail(
    req: MonitoringUnitDetailQueryWithDefaults,
  ): Promise<MonitoringUnitDetailDbDto[]>;

  abstract findUnitKey(
    req: MonitoringUnitResolveQueryWithDefaults,
  ): Promise<MonitoringUnitResolveResponseDto | null>;
}
