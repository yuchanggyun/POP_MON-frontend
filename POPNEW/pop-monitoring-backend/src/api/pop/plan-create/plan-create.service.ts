import { ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MetaCrudExecutor, WriteChainResult } from '../meta-crud/meta-crud.executor';
import { PLAN_CREATE_REGISTRY } from './plan-create.registry';
import { PlanCreateRepository } from './plan-create.repository';
import { validateSavePlanRows } from './dto/save-plan.dto';
import { validateBatchRows } from './dto/batch.dto';
import { validateShiftRows } from './dto/shift.dto';

export interface ListQuery {
  factUnit: number; srtDate: string; endDate: string;
  prodPlanNo: string; modelSeq: number; templateSeq: number; itemClassSeq: number;
}
export interface SaveBody { rows?: unknown; }
export interface SavePlanResult { ok: boolean; result: WriteChainResult | null; mintedPoPProcSeq: number | null; }
export interface SaveResult { ok: boolean; result: WriteChainResult | null; }

@Injectable()
export class PlanCreateService {
  constructor(
    private readonly executor: MetaCrudExecutor,
    private readonly repo: PlanCreateRepository,
    private readonly config: ConfigService,
  ) {}

  /** SSNew 마스터. SrtDate/EndDate 필수(ISNULL 기본값 없는 SP) — 컨트롤러가 기본 7일 창 보장. */
  async list(q: ListQuery): Promise<Record<string, unknown>[]> {
    return this.executor.execQuery(PLAN_CREATE_REGISTRY, 'list', {
      FactUnit: Number.isFinite(q.factUnit) ? q.factUnit : 0,
      SrtDate: q.srtDate, EndDate: q.endDate,
      ProdPlanNo: q.prodPlanNo ?? '',
      ModelSeq: Number.isFinite(q.modelSeq) ? q.modelSeq : 0,
      TemplateSeq: Number.isFinite(q.templateSeq) ? q.templateSeq : 0,
      ItemClassSeq: Number.isFinite(q.itemClassSeq) ? q.itemClassSeq : 0,
    });
  }
  /** 이원 드릴 A — 기존 계획(PoPProcSeq>0): 저장분+실적 재조회. */
  async drillExisting(poPProcSeq: number): Promise<Record<string, unknown>[]> {
    return this.executor.execQuery(PLAN_CREATE_REGISTRY, 'drillExisting', {
      PoPProcSeq: Number.isFinite(poPProcSeq) ? poPProcSeq : 0,
    });
  }
  /** 이원 드릴 B — 신규 계획: 템플릿+시작일 주말시프트 미리보기(DataBlock2). */
  async drillPreview(templateSeq: number, procSrtDate: string): Promise<Record<string, unknown>[]> {
    return this.executor.execQuery(PLAN_CREATE_REGISTRY, 'drillPreview', {
      TemplateSeq: Number.isFinite(templateSeq) ? templateSeq : 0,
      ProcSrtDate: procSrtDate,
    });
  }
  async lookups() {
    const [factUnits, templates, itemClasses, procLocations, models] = await Promise.all([
      this.repo.listFactUnits(), this.repo.listTemplates(), this.repo.listItemClasses(),
      this.repo.listProcLocations(), this.repo.listModels(),
    ]);
    return { factUnits, templates, itemClasses, procLocations, models };
  }

  /** 개별계획저장 — Check(채번)→Save 2스텝(input:'previous'=146002). 응답에서 minted PoPProcSeq 안전 추출(원본 Lua row1 고정 quirk 교정 — 사용자 결정 #3 예외). */
  async savePlan(body: SaveBody): Promise<SavePlanResult> {
    this.assertWriteEnabled();
    const rows = validateSavePlanRows(body?.rows ?? []);
    if (rows.length === 0) return { ok: true, result: null, mintedPoPProcSeq: null };
    const result = await this.executor.execWriteChain(
      PLAN_CREATE_REGISTRY, 'savePlan', rows as unknown as Record<string, unknown>[], this.writeUserSeq());
    const minted = result.ok
      ? Number(result.rows.find((r) => Number(r.PoPProcSeq) > 0)?.PoPProcSeq ?? 0) || null
      : null;
    return { ok: result.ok, result, mintedPoPProcSeq: minted };
  }

  /** 일괄계획저장 — 서버 생성형(입력 N계획 ≠ 출력 N×공정행). 프론트는 성공 후 반드시 재조회+재드릴. */
  async saveAll(body: SaveBody): Promise<SaveResult> {
    this.assertWriteEnabled();
    const rows = validateBatchRows(body?.rows ?? [], 'A');
    if (rows.length === 0) return { ok: true, result: null };
    const result = await this.executor.execWriteChain(
      PLAN_CREATE_REGISTRY, 'saveAll', rows as unknown as Record<string, unknown>[], this.writeUserSeq());
    return { ok: result.ok, result };
  }
  /** 일괄계획삭제 — 같은 체인 WorkingTag='D'. 실적 시 AllCheck Status 1044 → ok:false(메시지 전달). */
  async deleteAll(body: SaveBody): Promise<SaveResult> {
    this.assertWriteEnabled();
    const rows = validateBatchRows(body?.rows ?? [], 'D');
    if (rows.length === 0) return { ok: true, result: null };
    const result = await this.executor.execWriteChain(
      PLAN_CREATE_REGISTRY, 'saveAll', rows as unknown as Record<string, unknown>[], this.writeUserSeq());
    return { ok: result.ok, result };
  }
  /** ★direct — 일괄일정변경(계획 전체 시프트). */
  async shiftAll(body: SaveBody): Promise<SaveResult> {
    this.assertWriteEnabled();
    const rows = validateShiftRows(body?.rows ?? [], 'DB1');
    if (rows.length === 0) return { ok: true, result: null };
    const result = await this.executor.execWriteChain(
      PLAN_CREATE_REGISTRY, 'shiftAll', rows as unknown as Record<string, unknown>[], this.writeUserSeq());
    return { ok: result.ok, result };
  }
  /** ★direct — 개별일정변경(선택 공정행만). */
  async shiftProc(body: SaveBody): Promise<SaveResult> {
    this.assertWriteEnabled();
    const rows = validateShiftRows(body?.rows ?? [], 'DB2');
    if (rows.length === 0) return { ok: true, result: null };
    const result = await this.executor.execWriteChain(
      PLAN_CREATE_REGISTRY, 'shiftProc', rows as unknown as Record<string, unknown>[], this.writeUserSeq());
    return { ok: result.ok, result };
  }

  private assertWriteEnabled(): void {
    if (this.config.get<string>(PLAN_CREATE_REGISTRY.writeGateEnvKey) !== 'true') {
      throw new ForbiddenException(
        `쓰기 경로가 비활성화되어 있습니다 (${PLAN_CREATE_REGISTRY.writeGateEnvKey}).`,
      );
    }
  }
  private writeUserSeq(): number {
    return Number(this.config.get<string>('POP_META_USER_SEQ') ?? 603);
  }
}
