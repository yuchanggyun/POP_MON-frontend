import {
  PopWorkEntryZoneRow,
  PopWorkEntryWorkerPairRow,
  PopWorkEntryPlanRow,
  PopWorkEntryProcRow,
  PopWorkEntryProcWorkerRow,
  PopPbomRow,
  PopProcTypeStatusResult,
} from './dto/internal';
import {
  PopZonesQueryDto,
  PopWorkersQueryDto,
  PopPlansQueryDto,
  PopProcsQueryDto,
  PopProcWorkersQueryDto,
  PopPbomQueryDto,
  PopProcTypeStatusQueryDto,
} from './dto/request';
import {
  PopWriteChainKey,
  PopWriteResultRow,
} from './pop-work-entry.write.util';

export abstract class PopWorkEntryRepository {
  abstract execWriteChain(
    chainKey: PopWriteChainKey,
    rows: Record<string, unknown>[],
    userSeq: number,
  ): Promise<{ ok: boolean; rows: PopWriteResultRow[] }>;

  abstract fetchFactUnits(): Promise<{ FactUnit: number; FactUnitName: string }[]>;
  abstract fetchZones(query: PopZonesQueryDto): Promise<PopWorkEntryZoneRow[]>;
  abstract fetchWorkers(
    query: PopWorkersQueryDto,
  ): Promise<{ DeptSeq: number; EmpSeq: number; EmpName: string }[]>;
  abstract fetchPlans(query: PopPlansQueryDto): Promise<PopWorkEntryPlanRow[]>;
  abstract fetchProcs(query: PopProcsQueryDto): Promise<PopWorkEntryProcRow[]>;
  abstract fetchProcWorkers(
    query: PopProcWorkersQueryDto,
  ): Promise<PopWorkEntryProcWorkerRow[]>;
  abstract fetchPbom(query: PopPbomQueryDto): Promise<PopPbomRow[]>;
  abstract fetchProcTypeStatus(
    query: PopProcTypeStatusQueryDto,
  ): Promise<PopProcTypeStatusResult>;
  /** 팝업 조회 공통 (화이트리스트 SP + DataBlock1 필드) */
  abstract fetchPopupRows(
    sp: string,
    fields: Record<string, unknown>,
    userSeq?: number,
  ): Promise<Record<string, unknown>[]>;
}
