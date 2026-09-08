import { Injectable } from '@nestjs/common';
import { MonitoringRepository } from './monitoring.repository';
import {
  MonitoringBaseQueryDto,
  MonitoringDailyQueryDto,
  MonitoringProcessesQueryDto,
  MonitoringQueryWithFactUnit,
  MonitoringRealtimeQueryDto,
  MonitoringUnitDetailQueryDto,
  MonitoringUnitDetailQueryWithDefaults,
  MonitoringUnitListQueryDto,
  MonitoringUnitListQueryWithDefaults,
  MonitoringUnitResolveQueryDto,
  MonitoringUnitResolveQueryWithDefaults,
} from './dto/request';
import {
  MonitoringOverviewResponseDto,
  MonitoringUnitDetailResponseDto,
  MonitoringUnitListResponseDto,
  MonitoringUnitResolveResponseDto,
} from './dto/response';
import {
  transformProcColumns,
  transformProcessStatus,
} from 'src/api/cp/assembly/transformers/proc.transformer';
import { MonitoringProcRowsByProcessDto } from './dto/internal/proc.transform.dto';
import { buildUnitDetailTracks } from 'src/api/cp/assembly/transformers/unit-detail.transformer';
import { convertGubunToWaitingStatus } from 'src/api/cp/assembly/constants/process-status.const';
import { PinoLogger } from 'nestjs-pino';

@Injectable()
export class MonitoringService {
  private readonly defaultFactUnit = 2;

  constructor(
    private readonly repository: MonitoringRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(MonitoringService.name);
  }

  /**
   * 실시간 모니터링 데이터 조회
   * PROC_MAP을 사용하여 가변 PROC_* 컬럼을 고정된 processName 배열로 변환
   * 모든 row를 하나로 합쳐서 공정별로 그룹핑
   */
  async findRealtimeData(
    query: MonitoringRealtimeQueryDto,
  ): Promise<MonitoringOverviewResponseDto> {
    const normalizedQuery = this.applyDefaults(query);
    const rawData = await this.repository.findRealtimeData(normalizedQuery);

    return this.buildResponse(rawData, 'cp_monitoring_realtime');
  }

  /**
   * 일일 모니터링 데이터 조회
   */
  async findDailyData(
    query: MonitoringDailyQueryDto,
  ): Promise<MonitoringOverviewResponseDto> {
    const normalizedQuery = this.applyDefaults(query);
    const rawData = await this.repository.findDailyData(normalizedQuery);

    return this.buildResponse(rawData, 'cp_monitoring_daily');
  }

  /**
   * Processes - 공정 상태 조회
   */
  async findProcesses(
    query: MonitoringProcessesQueryDto,
  ): Promise<MonitoringOverviewResponseDto> {
    const normalizedQuery = this.applyDefaults(query);
    const rawData = await this.repository.findProcesses(normalizedQuery);

    return this.buildResponse(
      rawData,
      'cp_process_status',
      transformProcessStatus,
    );
  }

  /**
   * Processes - 대기/제공 공정 상태 조회
   */
  async findWaitingProcesses(
    query: MonitoringProcessesQueryDto,
  ): Promise<MonitoringOverviewResponseDto> {
    const normalizedQuery = this.applyDefaults(query);
    const rawData = await this.repository.findWaitingProcesses(normalizedQuery);

    return this.buildResponse(rawData, 'cp_process_waiting', (rows) =>
      transformProcessStatus(rows, convertGubunToWaitingStatus),
    );
  }

  /**
   * Units - 호기 목록 조회
   */
  async findUnitList(
    query: MonitoringUnitListQueryDto,
  ): Promise<MonitoringUnitListResponseDto[]> {
    const normalizedQuery = this.applyUnitListDefaults(query);
    return this.repository.findUnitList(normalizedQuery);
  }

  /**
   * Units - 특정 호기 공정 상세 조회
   */
  async findUnitDetail(
    query: MonitoringUnitDetailQueryDto,
  ): Promise<MonitoringUnitDetailResponseDto | null> {
    const normalizedQuery = this.applyUnitDefaults(query);
    const rows = await this.repository.findUnitDetail(normalizedQuery);
    const tracks = buildUnitDetailTracks(rows);

    if (tracks.length === 0) {
      return null;
    }

    if (tracks.length > 1) {
      this.logger.warn(
        {
          event: 'svc.monitoring.multiple_tracks',
          operation: 'cp_unit_detail',
          prodPlanSeq: query.prodPlanSeq,
          serialNo: query.serialNo,
          count: tracks.length,
        },
        'multiple tracks returned',
      );
    }

    return tracks[0];
  }

  /**
   * Units - 표시 텍스트(모델명+호기) → 상세조회 키 역해석
   * `units` 목록으로 해석되지 않는 카드(이미 입고·출고된 계획)를 위한 경로.
   */
  async findUnitKey(
    query: MonitoringUnitResolveQueryDto,
  ): Promise<MonitoringUnitResolveResponseDto | null> {
    const normalizedQuery: MonitoringUnitResolveQueryWithDefaults =
      this.applyDefaults(query);
    return this.repository.findUnitKey(normalizedQuery);
  }

  private buildResponse(
    rawData: any[],
    operation: string,
    transformer: (
      rows: any[],
    ) => MonitoringProcRowsByProcessDto = transformProcColumns,
  ): MonitoringOverviewResponseDto {
    this.logger.debug(
      {
        event: 'svc.monitoring.process_rows',
        operation,
        rowCount: rawData.length,
      },
      'processing raw rows',
    );

    const result = transformer(rawData);

    const totalCount = Object.values(result).reduce(
      (sum, tasks) => sum + tasks.length,
      0,
    );

    this.logger.debug(
      {
        event: 'svc.monitoring.merge_rows',
        operation,
        totalCount,
      },
      'merged rows',
    );

    return result;
  }

  private applyDefaults<T extends MonitoringBaseQueryDto>(
    query: T,
  ): MonitoringQueryWithFactUnit<T> {
    return {
      ...query,
      factUnit: query.factUnit ?? this.defaultFactUnit,
    };
  }

  private applyUnitDefaults(
    query: MonitoringUnitDetailQueryDto,
  ): MonitoringUnitDetailQueryWithDefaults {
    return {
      ...this.applyDefaults(query),
      specSeq: query.specSeq ?? 0,
      workingEndDate: query.workingEndDate ?? '',
    };
  }

  private applyUnitListDefaults(
    query: MonitoringUnitListQueryDto,
  ): MonitoringUnitListQueryWithDefaults {
    const prodPlanMonth = this.resolveProdPlanMonth(query);
    return {
      ...this.applyDefaults(query),
      prodPlanMonth,
      modelSeq: query.modelSeq ?? 0,
      serialNo: query.serialNo ?? '',
    };
  }

  private resolveProdPlanMonth(query: MonitoringUnitListQueryDto): string {
    const trimmedMonth =
      typeof query.prodPlanMonth === 'string' ? query.prodPlanMonth.trim() : '';
    if (trimmedMonth) return trimmedMonth;

    const now = new Date();
    const year = String(now.getFullYear());
    const month = String(now.getMonth() + 1).padStart(2, '0');
    return `${year}${month}`;
  }
}
