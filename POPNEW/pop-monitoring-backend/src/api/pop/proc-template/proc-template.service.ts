import { ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  MetaCrudExecutor,
  WriteChainResult,
} from '../meta-crud/meta-crud.executor';
import {
  assertUnambiguousParent,
  runMasterDetailSave,
} from '../meta-crud/master-detail-save';
import { PROC_TEMPLATE_REGISTRY } from './proc-template.registry';
import { ProcTemplateRepository, LookupRow } from './proc-template.repository';
import { validateMasterRows, validateDetailRows } from './dto/save.dto';

export interface SaveBody {
  master?: unknown;
  detail?: unknown;
  selectedTemplateSeq?: number;
}

export interface SaveResult {
  ok: boolean;
  results: {
    saveMaster?: WriteChainResult | null;
    saveItem?: WriteChainResult | null;
  };
}

/** unknown 필드 안전 문자열화(정렬용). */
function str(v: unknown): string {
  return v == null ? '' : String(v as string | number);
}

@Injectable()
export class ProcTemplateService {
  constructor(
    private readonly executor: MetaCrudExecutor,
    private readonly repo: ProcTemplateRepository,
    private readonly config: ConfigService,
  ) {}

  /** 마스터 조회 — SP 필터는 TemplateName 이름 1개뿐(ClassName 미반영, 스펙 §10-2). */
  async list(templateName: string): Promise<Record<string, unknown>[]> {
    const rows = await this.executor.execQuery(
      PROC_TEMPLATE_REGISTRY,
      'masterList',
      { TemplateName: templateName ?? '' },
    );
    // SP에 ORDER BY A.TemplateName 내장 — 동일 기준으로 안정 정렬(int 동등성 대조 기준).
    return [...rows].sort((a, b) =>
      str(a.TemplateName).localeCompare(str(b.TemplateName)),
    );
  }

  /** 디테일 드릴 — 부모 TemplateSeq 기준. SP에 ORDER BY A.Serl 내장. */
  async detail(templateSeq: number): Promise<Record<string, unknown>[]> {
    const rows = await this.executor.execQuery(
      PROC_TEMPLATE_REGISTRY,
      'detailList',
      { TemplateSeq: Number.isFinite(templateSeq) ? templateSeq : 0 },
    );
    return [...rows].sort((a, b) => Number(a.Serl ?? 0) - Number(b.Serl ?? 0));
  }

  async lookups(): Promise<{ classes: LookupRow[]; procTypes: LookupRow[] }> {
    const [classes, procTypes] = await Promise.all([
      this.repo.listClasses(),
      this.repo.listProcTypes(),
    ]);
    return { classes, procTypes };
  }

  async save(body: SaveBody): Promise<SaveResult> {
    // 0) 쓰기 게이트 — 어떤 실행기 호출보다 먼저(403 선차단)
    this.assertWriteEnabled();
    const master = validateMasterRows(body?.master ?? []);
    const detail = validateDetailRows(body?.detail ?? []);
    const userSeq = this.writeUserSeq();
    const selectedTemplateSeq = Number(body?.selectedTemplateSeq ?? 0);

    // 1) 모호한 부모키 조합 선제 거부(디테일이 있을 때만 — 부모 특정 필요, 화면3/4 동형)
    assertUnambiguousParent({
      master,
      detailCount: detail.length,
      selectedParentSeq: selectedTemplateSeq,
      messages: {
        aWithSelected:
          '신규 공정템플릿(A)과 기존 템플릿의 디테일을 한 번에 저장할 수 없습니다 — 신규를 먼저 저장하세요',
        multipleA:
          '신규 공정템플릿(A)이 여러 개라 디테일의 부모를 특정할 수 없습니다 — 하나씩 저장하세요',
        aWithDelete:
          '신규(A)와 삭제(D) 템플릿을 디테일과 함께 저장할 수 없습니다 — 흐름을 분리하세요',
        deleteWithDetail:
          '공정템플릿 삭제(계단삭제)와 디테일 저장을 함께 요청할 수 없습니다 — 삭제만 요청하세요',
      },
    });

    // 2) 마스터 D: Save SP가 EVDM_TPDPOPTemplate + EVDM_TPDPOPTemplateItem을 TemplateSeq JOIN
    //    직접 계단삭제(recon §1 Tier1, Save.L60-76). Sub 테이블이 없으므로 화면4의 reconcile 불요.
    if (master.some((r) => r.WorkingTag === 'D')) {
      const masterResult = await this.executor.execWriteChain(
        PROC_TEMPLATE_REGISTRY,
        'saveMaster',
        master as unknown as Record<string, unknown>[],
        userSeq,
      );
      return { ok: masterResult.ok, results: { saveMaster: masterResult } };
    }

    // 3) 부모 미확정 + 디테일 존재: 마스터만 실행 후 디테일 거부(화면3/4 동작 보존)
    const aCount = master.filter((r) => r.WorkingTag === 'A').length;
    const parentDeterminable = selectedTemplateSeq > 0 || aCount > 0;
    if (detail.length > 0 && !parentDeterminable) {
      let masterResult: WriteChainResult | null = null;
      if (master.length > 0) {
        masterResult = await this.executor.execWriteChain(
          PROC_TEMPLATE_REGISTRY,
          'saveMaster',
          master as unknown as Record<string, unknown>[],
          userSeq,
        );
        if (!masterResult.ok)
          return { ok: false, results: { saveMaster: masterResult } };
      }
      return {
        ok: false,
        results: {
          saveMaster: masterResult,
          saveItem: this.parentUndeterminedItem(),
        },
      };
    }

    // 4) A/U 흐름: 2체인 파이프라인(saveMaster → saveItem). 마스터 A면 채번 TemplateSeq export,
    //    selectedTemplateSeq>0(기존 부모)이면 시드 → Item 전 행에 int 스탬프. Serl은 ItemCheck가 채번.
    const pipe = await runMasterDetailSave({
      executor: this.executor,
      reg: PROC_TEMPLATE_REGISTRY,
      master: master as unknown as Record<string, unknown>[],
      detail: detail as unknown as Record<string, unknown>[],
      selectedParentSeq: selectedTemplateSeq,
      parentKeyField: 'TemplateSeq',
      userSeq,
    });

    return {
      ok: pipe.ok,
      results: {
        saveMaster: pipe.results.saveMaster ?? null,
        saveItem: pipe.results.saveItem ?? null,
      },
    };
  }

  private parentUndeterminedItem(): WriteChainResult {
    return {
      ok: false,
      rows: [
        {
          Status: -1,
          Result: '부모 공정템플릿(TemplateSeq) 미확정 — 마스터 저장 또는 선택 필요',
        },
      ],
    };
  }

  private assertWriteEnabled(): void {
    if (
      this.config.get<string>(PROC_TEMPLATE_REGISTRY.writeGateEnvKey) !== 'true'
    ) {
      throw new ForbiddenException(
        `쓰기 경로가 비활성화되어 있습니다 (${PROC_TEMPLATE_REGISTRY.writeGateEnvKey}).`,
      );
    }
  }
  private writeUserSeq(): number {
    return Number(this.config.get<string>('POP_META_USER_SEQ') ?? 603);
  }
}
