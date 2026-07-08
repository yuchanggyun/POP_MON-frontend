import { ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MetaCrudExecutor, WriteChainResult } from '../meta-crud/meta-crud.executor';
import { LOCATION_PROC_TYPE_REGISTRY } from './location-proc-type.registry';
import { LocationProcTypeRepository, LookupRow } from './location-proc-type.repository';
import { validateSaveRows } from './dto/save-row.dto';

@Injectable()
export class LocationProcTypeService {
  constructor(
    private readonly executor: MetaCrudExecutor,
    private readonly repo: LocationProcTypeRepository,
    private readonly config: ConfigService,
  ) {}

  async list(procSeq: string, procLocSeq: number, bizUnit: number): Promise<Record<string, unknown>[]> {
    const rows = await this.executor.execQuery(LOCATION_PROC_TYPE_REGISTRY, 'list', {
      ProcSeq: Number(procSeq) || 0,
      ProcLocSeq: Number.isFinite(procLocSeq) ? procLocSeq : 0,
      BizUnit: Number.isFinite(bizUnit) ? bizUnit : 0,
    });
    return [...rows].sort(
      (a, b) =>
        Number(a.ProcLocSeq) - Number(b.ProcLocSeq) ||
        Number(a.ProcSeq) - Number(b.ProcSeq) ||
        Number(a.LocSeq) - Number(b.LocSeq),
    );
  }

  async lookups(): Promise<{ procs: LookupRow[]; locations: LookupRow[]; bizUnits: LookupRow[] }> {
    const [procs, locations, bizUnits] = await Promise.all([
      this.repo.listProcs(),
      this.repo.listLocations(),
      this.repo.listBizUnits(),
    ]);
    return { procs, locations, bizUnits };
  }

  async save(rows: unknown): Promise<WriteChainResult> {
    this.assertWriteEnabled();
    const validated = validateSaveRows(rows);
    return this.executor.execWriteChain(
      LOCATION_PROC_TYPE_REGISTRY,
      'save',
      validated as unknown as Record<string, unknown>[],
      this.writeUserSeq(),
    );
  }

  private assertWriteEnabled(): void {
    if (this.config.get<string>(LOCATION_PROC_TYPE_REGISTRY.writeGateEnvKey) !== 'true') {
      throw new ForbiddenException(
        `쓰기 경로가 비활성화되어 있습니다 (${LOCATION_PROC_TYPE_REGISTRY.writeGateEnvKey}).`,
      );
    }
  }

  private writeUserSeq(): number {
    return Number(this.config.get<string>('POP_META_USER_SEQ') ?? 603);
  }
}
