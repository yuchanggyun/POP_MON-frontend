import { ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MetaCrudExecutor, WriteChainResult } from '../meta-crud/meta-crud.executor';
import { PROC_SPEC_REGISTRY } from './proc-spec.registry';
import { ProcSpecRepository, LookupRow, SpecDetailRow } from './proc-spec.repository';
import { validateSaveRows } from './dto/save.dto';

export interface SaveBody { rows?: unknown; }
export interface SaveResult { ok: boolean; result: WriteChainResult | null; }

@Injectable()
export class ProcSpecService {
  constructor(
    private readonly executor: MetaCrudExecutor,
    private readonly repo: ProcSpecRepository,
    private readonly config: ConfigService,
  ) {}

  /** SSNew 마스터(사양그룹). TemplateSeq/BizUnit optional(0=전체). */
  async list(templateSeq: number, bizUnit: number): Promise<Record<string, unknown>[]> {
    return this.executor.execQuery(PROC_SPEC_REGISTRY, 'list', {
      TemplateSeq: Number.isFinite(templateSeq) ? templateSeq : 0,
      BizUnit: Number.isFinite(bizUnit) ? bizUnit : 0,
    });
  }
  /** SSNew2 공정흐름(드릴). */
  async procTypes(templateSeq: number): Promise<Record<string, unknown>[]> {
    return this.executor.execQuery(PROC_SPEC_REGISTRY, 'procTypes', {
      TemplateSeq: Number.isFinite(templateSeq) ? templateSeq : 0,
    });
  }
  /** SSNew3 사양세부(드릴·편집대상). */
  async items(templateSeq: number, procTypeSeq: number): Promise<Record<string, unknown>[]> {
    return this.executor.execQuery(PROC_SPEC_REGISTRY, 'items', {
      TemplateSeq: Number.isFinite(templateSeq) ? templateSeq : 0,
      ProcTypeSeq: Number.isFinite(procTypeSeq) ? procTypeSeq : 0,
    });
  }
  async lookups(): Promise<{ templates: LookupRow[]; bizUnits: LookupRow[] }> {
    const [templates, bizUnits] = await Promise.all([
      this.repo.listTemplates(),
      this.repo.listBizUnits(),
    ]);
    return { templates, bizUnits };
  }
  async specDetail(specSeq: number): Promise<SpecDetailRow[]> {
    return specSeq > 0 ? this.repo.listSpecDetail(specSeq) : [];
  }

  /** SP evdm_SPDPOPTempSpecSave — per-row WorkingTag(A/U/D)로 D/U/A 판단. */
  async save(body: SaveBody): Promise<SaveResult> {
    this.assertWriteEnabled(); // 403 선차단
    const rows = validateSaveRows(body?.rows ?? []); // 경계검증 + 빈행/중복 제거
    const userSeq = this.writeUserSeq();
    if (rows.length === 0) return { ok: true, result: null }; // 저장할 유효행 없음
    const result = await this.executor.execWriteChain(
      PROC_SPEC_REGISTRY, 'save',
      rows as unknown as Record<string, unknown>[], userSeq,
    );
    return { ok: result.ok, result };
  }

  private assertWriteEnabled(): void {
    if (this.config.get<string>(PROC_SPEC_REGISTRY.writeGateEnvKey) !== 'true') {
      throw new ForbiddenException(
        `쓰기 경로가 비활성화되어 있습니다 (${PROC_SPEC_REGISTRY.writeGateEnvKey}).`,
      );
    }
  }
  private writeUserSeq(): number {
    return Number(this.config.get<string>('POP_META_USER_SEQ') ?? 603);
  }
}
