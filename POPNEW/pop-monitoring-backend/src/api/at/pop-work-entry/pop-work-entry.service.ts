import { Injectable } from '@nestjs/common';
import { PopWorkEntryRepository } from './pop-work-entry.repository';
import {
  PopZonesQueryDto,
  PopWorkersQueryDto,
  PopPlansQueryDto,
  PopProcsQueryDto,
  PopProcWorkersQueryDto,
} from './dto/request';
import {
  PopWorkEntryZoneRow,
  PopWorkEntryWorkerPairRow,
  PopWorkEntryPlanRow,
  PopWorkEntryProcRow,
  PopWorkEntryProcWorkerRow,
} from './dto/internal';

function toNum(v: unknown): number | null {
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

@Injectable()
export class PopWorkEntryService {
  constructor(private readonly repository: PopWorkEntryRepository) {}

  fetchZones(query: PopZonesQueryDto): Promise<PopWorkEntryZoneRow[]> {
    return this.repository.fetchZones(query);
  }

  fetchWorkers(
    query: PopWorkersQueryDto,
  ): Promise<PopWorkEntryWorkerPairRow[]> {
    return this.repository.fetchWorkers(query);
  }

  async fetchPlans(query: PopPlansQueryDto): Promise<PopWorkEntryPlanRow[]> {
    const rows = await this.repository.fetchPlans(query);
    // decimal(…,5) → number 정규화 (5.00000 → 5)
    return rows.map((r) => ({
      ...r,
      PlannedQty: toNum(r.PlannedQty),
      ActualQty: toNum(r.ActualQty),
    }));
  }

  async fetchProcs(query: PopProcsQueryDto): Promise<PopWorkEntryProcRow[]> {
    const rows = await this.repository.fetchProcs(query);
    return rows.map((r) => ({
      ...r,
      PlannedQty: toNum(r.PlannedQty),
      ActualQty: toNum(r.ActualQty),
      CompletedQty: toNum(r.CompletedQty),
    }));
  }

  async fetchProcWorkers(
    query: PopProcWorkersQueryDto,
  ): Promise<PopWorkEntryProcWorkerRow[]> {
    const rows = await this.repository.fetchProcWorkers(query);
    return rows.map((r) => ({ ...r, ActualQty: toNum(r.ActualQty) }));
  }
}
