import { ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MetaCrudExecutor, WriteChainResult } from '../meta-crud/meta-crud.executor';
import { PLAN_PBOM_LINK_REGISTRY } from './plan-pbom-link.registry';
import { PlanPbomLinkRepository, LookupRow } from './plan-pbom-link.repository';
import { validateSaveRows } from './dto/save.dto';

export interface SaveBody { rows?: unknown; }
export interface SaveResult { ok: boolean; result: WriteChainResult | null; }

@Injectable()
export class PlanPbomLinkService {
  constructor(
    private readonly executor: MetaCrudExecutor,
    private readonly repo: PlanPbomLinkRepository,
    private readonly config: ConfigService,
  ) {}

  /** SSNew 마스터(생산계획PBOM). TemplateSeq/BizUnit optional(0=전체). */
  async list(templateSeq: number, bizUnit: number): Promise<Record<string, unknown>[]> {
    return this.executor.execQuery(PLAN_PBOM_LINK_REGISTRY, 'list', {
      TemplateSeq: Number.isFinite(templateSeq) ? templateSeq : 0,
      BizUnit: Number.isFinite(bizUnit) ? bizUnit : 0,
    });
  }
  /** SSNew2 공정흐름(드릴, 화면7 공유 SP/serviceSeq override). */
  async procTypes(templateSeq: number): Promise<Record<string, unknown>[]> {
    return this.executor.execQuery(PLAN_PBOM_LINK_REGISTRY, 'procTypes', {
      TemplateSeq: Number.isFinite(templateSeq) ? templateSeq : 0,
    });
  }
  /** SSNew3 PBOM/공정 연결 항목(드릴·편집대상). */
  async items(templateSeq: number, popProcTypeSeq: number): Promise<Record<string, unknown>[]> {
    return this.executor.execQuery(PLAN_PBOM_LINK_REGISTRY, 'items', {
      TemplateSeq: Number.isFinite(templateSeq) ? templateSeq : 0,
      POPProcTypeSeq: Number.isFinite(popProcTypeSeq) ? popProcTypeSeq : 0,
    });
  }
  async lookups(): Promise<{ templates: LookupRow[]; bizUnits: LookupRow[]; procTypeMaster: LookupRow[] }> {
    const [templates, bizUnits, procTypeMaster] = await Promise.all([
      this.repo.listTemplates(),
      this.repo.listBizUnits(),
      this.repo.listProcTypeMaster(),
    ]);
    return { templates, bizUnits, procTypeMaster };
  }

  /** SP evdm_SPDPOPBomProcSave — per-row WorkingTag(A/U/D)로 D/U/A 판단. Check→Save 2스텝. */
  async save(body: SaveBody): Promise<SaveResult> {
    this.assertWriteEnabled(); // 403 선차단
    const rows = validateSaveRows(body?.rows ?? []); // 경계검증 + 빈행/중복 제거
    const userSeq = this.writeUserSeq();
    if (rows.length === 0) return { ok: true, result: null }; // 저장할 유효행 없음
    const result = await this.executor.execWriteChain(
      PLAN_PBOM_LINK_REGISTRY, 'save',
      rows as unknown as Record<string, unknown>[], userSeq,
    );
    return { ok: result.ok, result };
  }

  private assertWriteEnabled(): void {
    if (this.config.get<string>(PLAN_PBOM_LINK_REGISTRY.writeGateEnvKey) !== 'true') {
      throw new ForbiddenException(
        `쓰기 경로가 비활성화되어 있습니다 (${PLAN_PBOM_LINK_REGISTRY.writeGateEnvKey}).`,
      );
    }
  }
  private writeUserSeq(): number {
    return Number(this.config.get<string>('POP_META_USER_SEQ') ?? 603);
  }
}
