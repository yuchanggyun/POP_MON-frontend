import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MetaCrudExecutor, WriteChainResult } from '../meta-crud/meta-crud.executor';
import { PLAN_RESULT_VIEW_REGISTRY } from './plan-result-view.registry';
import { PlanResultViewRepository } from './plan-result-view.repository';
import { validateShiftAllRows } from './dto/shift.dto';

// 시작일자 | 종료일자 (UMinor MajorSeq=2000282). SP WHERE는 이 두 값 외엔 전체가 거짓 → 0행(recon §3).
export const IF_DATE_VALUES = ['2000282001', '2000282002'] as const;

export interface ListQuery {
  prodPlanNo: string; factUnit: number; templateSeq: number;
  srtDate: string; endDate: string; procTypeSeq: number; ifDate: string;
}
export interface SaveBody { rows?: unknown; }
export interface SaveResult { ok: boolean; result: WriteChainResult | null; }

@Injectable()
export class PlanResultViewService {
  constructor(
    private readonly executor: MetaCrudExecutor,
    private readonly repo: PlanResultViewRepository,
    private readonly config: ConfigService,
  ) {}

  /** SSNew flat 리스트. ifDate 두 값 외 400(SP는 그 외 값에서 조용한 0행 — recon §3). */
  async list(q: ListQuery): Promise<Record<string, unknown>[]> {
    if (!IF_DATE_VALUES.includes(q.ifDate as (typeof IF_DATE_VALUES)[number])) {
      throw new BadRequestException(`ifDate: ${IF_DATE_VALUES.join('|')} 중 하나`);
    }
    return this.executor.execQuery(PLAN_RESULT_VIEW_REGISTRY, 'list', {
      ProdPlanNo: q.prodPlanNo ?? '',
      FactUnit: Number.isFinite(q.factUnit) ? q.factUnit : 0,
      TemplateSeq: Number.isFinite(q.templateSeq) ? q.templateSeq : 0,
      SrtDate: q.srtDate, EndDate: q.endDate,
      ProcTypeSeq: Number.isFinite(q.procTypeSeq) ? q.procTypeSeq : 0,
      ifDate: q.ifDate,
    });
  }
  async lookups() {
    const [factUnits, templates, procTypes] = await Promise.all([
      this.repo.listFactUnits(), this.repo.listTemplates(), this.repo.listProcTypes()]);
    return { factUnits, templates, procTypes };
  }

  /** ★direct 쓰기 — 게이트+세션+DTO(dedupe)가 방어선. 프론트는 성공 후 재조회(mtd6_exec5 재현). */
  async shiftAll(body: SaveBody): Promise<SaveResult> {
    this.assertWriteEnabled();
    const rows = validateShiftAllRows(body?.rows ?? []);
    if (rows.length === 0) return { ok: true, result: null };
    const result = await this.executor.execWriteChain(
      PLAN_RESULT_VIEW_REGISTRY, 'shiftAll', rows as unknown as Record<string, unknown>[], this.writeUserSeq());
    return { ok: result.ok, result };
  }

  private assertWriteEnabled(): void {
    if (this.config.get<string>(PLAN_RESULT_VIEW_REGISTRY.writeGateEnvKey) !== 'true') {
      throw new ForbiddenException(
        `쓰기 경로가 비활성화되어 있습니다 (${PLAN_RESULT_VIEW_REGISTRY.writeGateEnvKey}).`,
      );
    }
  }
  private writeUserSeq(): number {
    return Number(this.config.get<string>('POP_META_USER_SEQ') ?? 603);
  }
}
