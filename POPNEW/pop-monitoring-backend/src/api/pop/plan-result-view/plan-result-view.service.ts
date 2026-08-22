import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MetaCrudExecutor, WriteChainResult } from '../meta-crud/meta-crud.executor';
import { PLAN_RESULT_VIEW_REGISTRY } from './plan-result-view.registry';
import { PlanResultViewRepository } from './plan-result-view.repository';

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

  // shiftAll()은 Task 3에서 구현(assertWriteEnabled/writeUserSeq만 미리 포함 — 화면9 서식, tsc 파손 방지 위해 POST 미노출).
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
