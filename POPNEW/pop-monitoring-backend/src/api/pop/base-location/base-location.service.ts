import { ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MetaCrudExecutor, WriteChainResult } from '../meta-crud/meta-crud.executor';
import { BASE_LOCATION_REGISTRY } from './base-location.registry';
import { BaseLocationRepository, BizUnitRow } from './base-location.repository';
import { validateSaveRows } from './dto/save-row.dto';

@Injectable()
export class BaseLocationService {
  constructor(
    private readonly executor: MetaCrudExecutor,
    private readonly repo: BaseLocationRepository,
    private readonly config: ConfigService,
  ) {}

  async list(procLocName: string, bizUnit: number): Promise<Record<string, unknown>[]> {
    const rows = await this.executor.execQuery(BASE_LOCATION_REGISTRY, 'list', {
      ProcLocName: procLocName ?? '',
      BizUnit: Number.isFinite(bizUnit) ? bizUnit : 0,
    });
    // 무정렬 SP → 정렬 명시 (스펙 §7)
    return [...rows].sort(
      (a, b) =>
        Number(a.BizUnit) - Number(b.BizUnit) ||
        Number(a.ProcLocSeq) - Number(b.ProcLocSeq),
    );
  }

  async bizUnits(): Promise<BizUnitRow[]> {
    return this.repo.listBizUnits();
  }

  async save(rows: unknown): Promise<WriteChainResult> {
    this.assertWriteEnabled();
    const validated = validateSaveRows(rows);
    return this.executor.execWriteChain(
      BASE_LOCATION_REGISTRY,
      'save',
      validated as unknown as Record<string, unknown>[],
      this.writeUserSeq(),
    );
  }

  /** 쓰기 게이트: env POP_META_LOCATION_WRITE_ENABLED=true 일 때만 허용 */
  private assertWriteEnabled(): void {
    if (this.config.get<string>(BASE_LOCATION_REGISTRY.writeGateEnvKey) !== 'true') {
      throw new ForbiddenException(
        `쓰기 경로가 비활성화되어 있습니다 (${BASE_LOCATION_REGISTRY.writeGateEnvKey}).`,
      );
    }
  }

  private writeUserSeq(): number {
    return Number(this.config.get<string>('POP_META_USER_SEQ') ?? 603);
  }
}
