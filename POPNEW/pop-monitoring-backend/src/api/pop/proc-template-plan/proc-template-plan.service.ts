import { ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  MetaCrudExecutor,
  WriteChainResult,
} from '../meta-crud/meta-crud.executor';
import { PROC_TEMPLATE_PLAN_REGISTRY } from './proc-template-plan.registry';
import { ProcTemplatePlanRepository, LookupRow } from './proc-template-plan.repository';
import { validateSaveRows } from './dto/save.dto';

export interface CandidateQuery {
  factUnit?: string;
  srtDate?: string;
  endDate?: string;
  prodPlanNo?: string;
  modelSeq?: number;
  itemClassSeq?: number;
  templateSeq?: number;
}
export interface SaveBody {
  rows?: unknown;
}
export interface SaveResult {
  ok: boolean;
  result: WriteChainResult | null;
}

@Injectable()
export class ProcTemplatePlanService {
  constructor(
    private readonly executor: MetaCrudExecutor,
    private readonly repo: ProcTemplatePlanRepository,
    private readonly config: ConfigService,
  ) {}

  /** 마스터 후보(7파라미터, 전 optional). candidates는 ServiceSeq 2003098 override(registry).
   *  ⚠ SP 원문(.206 실측 2026-07-22): 날짜만은 빈값 가드가 없다(`SrtDate <= @EndDate`) —
   *  빈 종료일이면 무조건 0행. 웹 date 입력('YYYY-MM-DD')도 DB 포맷('YYYYMMDD')과 달라
   *  정규화 필수. 빈값은 전체 범위로 치환(스펙 §2.1 "미지정 시 전체" 확정). */
  async candidates(q: CandidateQuery): Promise<Record<string, unknown>[]> {
    const day = (v: string | undefined, fallback: string): string => {
      const s = String(v ?? '').replace(/-/g, '').trim();
      return /^\d{8}$/.test(s) ? s : fallback;
    };
    return this.executor.execQuery(PROC_TEMPLATE_PLAN_REGISTRY, 'candidates', {
      FactUnit: q.factUnit ?? '',
      SrtDate: day(q.srtDate, '19000101'),
      EndDate: day(q.endDate, '29991231'),
      ProdPlanNo: q.prodPlanNo ?? '',
      ModelSeq: Number(q.modelSeq ?? 0),
      ItemClassSeq: Number(q.itemClassSeq ?? 0),
      TemplateSeq: Number(q.templateSeq ?? 0),
    });
  }

  /** "조회" — 템플릿 구조+저장 기본값(편집·저장 소스). ORDER BY TemplatProcNo/CD_PATH 내장. */
  async schedule(templateSeq: number): Promise<Record<string, unknown>[]> {
    return this.executor.execQuery(PROC_TEMPLATE_PLAN_REGISTRY, 'schedule', {
      TemplateSeq: Number.isFinite(templateSeq) ? templateSeq : 0,
    });
  }

  /** 더블클릭 — 실운영 조인(읽기전용 참고). */
  async actual(popProcSeq: number): Promise<Record<string, unknown>[]> {
    return this.executor.execQuery(PROC_TEMPLATE_PLAN_REGISTRY, 'actual', {
      PoPProcSeq: Number.isFinite(popProcSeq) ? popProcSeq : 0,
    });
  }

  async lookups(): Promise<{
    templates: LookupRow[];
    procLocs: LookupRow[];
    factUnits: LookupRow[];
    models: LookupRow[];
    itemClasses: LookupRow[];
  }> {
    // Model MajorSeq=2001(품목소분류) — Task2 Step1 실측 확정(repository.ts 클래스 주석 근거).
    const MODEL_MAJOR = 2001;
    const [templates, procLocs, factUnits, models, itemClasses] =
      await Promise.all([
        this.repo.listTemplates(),
        this.repo.listProcLocs(),
        this.repo.listFactUnits(),
        this.repo.listModels(MODEL_MAJOR),
        this.repo.listItemClasses(),
      ]);
    return { templates, procLocs, factUnits, models, itemClasses };
  }

  async save(body: SaveBody): Promise<SaveResult> {
    this.assertWriteEnabled(); // 403 선차단
    const rows = validateSaveRows(body?.rows ?? []); // ProcTypeSeq<=0 제외
    const userSeq = this.writeUserSeq();
    if (rows.length === 0) return { ok: true, result: null }; // 저장할 유효행 없음
    const result = await this.executor.execWriteChain(
      PROC_TEMPLATE_PLAN_REGISTRY,
      'save',
      rows as unknown as Record<string, unknown>[],
      userSeq,
    );
    return { ok: result.ok, result };
  }

  private assertWriteEnabled(): void {
    if (
      this.config.get<string>(PROC_TEMPLATE_PLAN_REGISTRY.writeGateEnvKey) !==
      'true'
    ) {
      throw new ForbiddenException(
        `쓰기 경로가 비활성화되어 있습니다 (${PROC_TEMPLATE_PLAN_REGISTRY.writeGateEnvKey}).`,
      );
    }
  }
  private writeUserSeq(): number {
    return Number(this.config.get<string>('POP_META_USER_SEQ') ?? 603);
  }
}
