import {
  VirtOrdersQueryDto,
  VirtProcsQueryDto,
  VirtWorkersQueryDto,
  TemplatesQueryDto,
  TemplateProcsQueryDto,
  ModelsQueryDto,
  MapCandidatesQueryDto,
} from './dto/request/query.dto';
import {
  VirtIssueDto,
  VirtCancelDto,
  VirtWorkSaveDto,
  VirtWorkerSaveDto,
  VirtMapDto,
} from './dto/request/write.dto';

export type Row = Record<string, unknown>;

export abstract class PopVirtWorkEntryRepository {
  abstract fetchVirtOrders(q: VirtOrdersQueryDto): Promise<Row[]>;
  abstract fetchVirtProcs(q: VirtProcsQueryDto): Promise<Row[]>;
  abstract fetchVirtWorkers(q: VirtWorkersQueryDto): Promise<Row[]>;
  abstract fetchTemplates(q: TemplatesQueryDto): Promise<Row[]>;
  abstract fetchTemplateProcs(q: TemplateProcsQueryDto): Promise<Row[]>;
  abstract fetchModels(q: ModelsQueryDto): Promise<Row[]>;
  abstract fetchMapCandidates(q: MapCandidatesQueryDto): Promise<{
    candidates: Row[];
    virtProcs: Row[];
    truncated: boolean;
  }>;
  abstract issueOrder(dto: VirtIssueDto, procs: Row[]): Promise<{ virtOrderSeq: number; virtOrderNo: string }>;
  abstract cancelOrder(dto: VirtCancelDto): Promise<void>;
  abstract saveWork(dto: VirtWorkSaveDto): Promise<{ virtWorkSeq?: number }>;
  abstract saveWorker(dto: VirtWorkerSaveDto): Promise<void>;
  abstract executeMap(dto: VirtMapDto): Promise<{ transferred: number }>;
}
