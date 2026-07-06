import {
  PopWorkEntryZoneRow,
  PopWorkEntryWorkerPairRow,
  PopWorkEntryPlanRow,
  PopWorkEntryProcRow,
  PopWorkEntryProcWorkerRow,
} from './dto/internal';
import {
  PopZonesQueryDto,
  PopWorkersQueryDto,
  PopPlansQueryDto,
  PopProcsQueryDto,
  PopProcWorkersQueryDto,
} from './dto/request';

export abstract class PopWorkEntryRepository {
  abstract fetchZones(query: PopZonesQueryDto): Promise<PopWorkEntryZoneRow[]>;
  abstract fetchWorkers(
    query: PopWorkersQueryDto,
  ): Promise<PopWorkEntryWorkerPairRow[]>;
  abstract fetchPlans(query: PopPlansQueryDto): Promise<PopWorkEntryPlanRow[]>;
  abstract fetchProcs(query: PopProcsQueryDto): Promise<PopWorkEntryProcRow[]>;
  abstract fetchProcWorkers(
    query: PopProcWorkersQueryDto,
  ): Promise<PopWorkEntryProcWorkerRow[]>;
}
