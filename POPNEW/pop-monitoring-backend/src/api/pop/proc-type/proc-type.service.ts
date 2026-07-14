import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  MetaCrudExecutor,
  WriteChainResult,
} from '../meta-crud/meta-crud.executor';
import { runPipeline } from '../meta-crud/meta-crud.pipeline';
import { PROC_TYPE_REGISTRY } from './proc-type.registry';
import { ProcTypeRepository, LookupRow } from './proc-type.repository';
import { validateMasterRows, validateDetailRows } from './dto/save.dto';

export interface SaveBody {
  master?: unknown;
  detail?: unknown;
  selectedProcTypeSeq?: number;
}

/** unknown 필드 안전 문자열화(정렬용). null/undefined→'', 그 외 원시값 문자열. */
function str(v: unknown): string {
  return v == null ? '' : String(v as string | number);
}

export interface SaveResult {
  ok: boolean;
  results: {
    saveMaster?: WriteChainResult | null;
    saveItem?: WriteChainResult | null;
    saveSub?: WriteChainResult | null;
  };
}

@Injectable()
export class ProcTypeService {
  constructor(
    private readonly executor: MetaCrudExecutor,
    private readonly repo: ProcTypeRepository,
    private readonly config: ConfigService,
  ) {}

  async list(procTypeName: string): Promise<Record<string, unknown>[]> {
    const rows = await this.executor.execQuery(
      PROC_TYPE_REGISTRY,
      'masterList',
      {
        ProcTypeName: procTypeName ?? '',
      },
    );
    return [...rows].sort((a, b) =>
      str(a.ProcTypeName).localeCompare(str(b.ProcTypeName)),
    );
  }

  async detail(procTypeSeq: number): Promise<Record<string, unknown>[]> {
    const rows = await this.executor.execQuery(
      PROC_TYPE_REGISTRY,
      'detailList',
      {
        ProcTypeSeq: Number.isFinite(procTypeSeq) ? procTypeSeq : 0,
      },
    );
    return [...rows].sort(
      (a, b) =>
        Number(a.ProcNo ?? 0) - Number(b.ProcNo ?? 0) ||
        str(a.ProcName).localeCompare(str(b.ProcName)),
    );
  }

  async lookups(): Promise<{
    procs: LookupRow[];
    workCenters: LookupRow[];
    factUnits: LookupRow[];
    movTypes: LookupRow[];
    timeUnits: LookupRow[];
  }> {
    const [procs, workCenters, factUnits, movTypes, timeUnits] =
      await Promise.all([
        this.repo.listProcs(),
        this.repo.listWorkCenters(),
        this.repo.listFactUnits(),
        this.repo.listMovTypes(),
        this.repo.listTimeUnits(),
      ]);
    return { procs, workCenters, factUnits, movTypes, timeUnits };
  }

  async save(body: SaveBody): Promise<SaveResult> {
    // 0) 쓰기 게이트 — 어떤 실행기 호출보다 먼저(403 선차단)
    this.assertWriteEnabled();
    const master = validateMasterRows(body?.master ?? []);
    const detail = validateDetailRows(body?.detail ?? []);
    const userSeq = this.writeUserSeq();
    const selectedProcTypeSeq = Number(body?.selectedProcTypeSeq ?? 0);

    const aCount = master.filter((r) => r.WorkingTag === 'A').length;
    const hasMasterDelete = master.some((r) => r.WorkingTag === 'D');

    // 1) 모호한 부모키 조합 선제 거부(디테일이 있을 때만 — 부모 특정 필요, 화면3 동형)
    if (detail.length > 0) {
      if (selectedProcTypeSeq > 0 && aCount > 0)
        throw new BadRequestException(
          '신규 공정흐름유형(A)과 기존 유형의 디테일을 한 번에 저장할 수 없습니다 — 신규를 먼저 저장하세요',
        );
      if (aCount > 1)
        throw new BadRequestException(
          '신규 공정흐름유형(A)이 여러 개라 디테일의 부모를 특정할 수 없습니다 — 하나씩 저장하세요',
        );
      if (aCount > 0 && hasMasterDelete)
        throw new BadRequestException(
          '신규(A)와 삭제(D) 유형을 디테일과 함께 저장할 수 없습니다 — 흐름을 분리하세요',
        );
      // 마스터 삭제(계단삭제)와 디테일 저장은 상충 — 계단삭제가 디테일을 지워버림
      if (hasMasterDelete)
        throw new BadRequestException(
          '공정흐름유형 삭제(계단삭제)와 디테일 저장을 함께 요청할 수 없습니다 — 삭제만 요청하세요',
        );
    }

    // 2) 마스터 D: 마스터 Save가 Item을 ProcTypeSeq JOIN으로 계단삭제(recon §7-6).
    //    Sub 고아는 SubSave 전역 고아삭제가 후속 저장에서 정리(스펙 §4.4). saveMaster 체인만 실행.
    if (hasMasterDelete) {
      const masterResult = await this.executor.execWriteChain(
        PROC_TYPE_REGISTRY,
        'saveMaster',
        master as unknown as Record<string, unknown>[],
        userSeq,
      );
      return { ok: masterResult.ok, results: { saveMaster: masterResult } };
    }

    // 3) 부모 미확정 + 디테일 존재: 마스터만 실행 후 디테일 거부(기존 동작 보존)
    const parentDeterminable = selectedProcTypeSeq > 0 || aCount > 0;
    if (detail.length > 0 && !parentDeterminable) {
      let masterResult: WriteChainResult | null = null;
      if (master.length > 0) {
        masterResult = await this.executor.execWriteChain(
          PROC_TYPE_REGISTRY,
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

    // 4) A/U 흐름: 3-체인 선언형 파이프라인.
    //    - 마스터 A: 파이프라인이 채번 ProcTypeSeq를 export → Item·Sub에 int 주입
    //    - selectedProcTypeSeq>0(기존 부모, 마스터 미변경/U): keyBag에 부모키 시드
    //    - Serl 피드포워드: saveSub source={fromChainOutput:'saveItem'} — ItemSave 출력행(채번 Serl echo)
    //      을 자원 6컬럼으로 투영(실측 ItemCheck SP L434-440: SET Serl=@Serl+DataSeq → SELECT * FROM #temp)
    const seedKeyBag: Record<
      string,
      { scalar?: Record<string, unknown>; rows?: Record<string, unknown>[] }
    > =
      selectedProcTypeSeq > 0
        ? { saveMaster: { scalar: { ProcTypeSeq: selectedProcTypeSeq } } }
        : {};
    const pipe = await runPipeline(
      this.executor,
      PROC_TYPE_REGISTRY,
      {
        master: master as unknown as Record<string, unknown>[],
        detail: detail as unknown as Record<string, unknown>[],
      },
      userSeq,
      seedKeyBag,
    );
    return {
      ok: pipe.ok,
      results: {
        saveMaster: pipe.results.saveMaster ?? null,
        saveItem: pipe.results.saveItem ?? null,
        saveSub: pipe.results.saveSub ?? null,
      },
    };
  }

  private parentUndeterminedItem(): WriteChainResult {
    return {
      ok: false,
      rows: [
        {
          Status: -1,
          Result:
            '부모 공정흐름유형(ProcTypeSeq) 미확정 — 마스터 저장 또는 선택 필요',
        },
      ],
    };
  }

  private assertWriteEnabled(): void {
    if (
      this.config.get<string>(PROC_TYPE_REGISTRY.writeGateEnvKey) !== 'true'
    ) {
      throw new ForbiddenException(
        `쓰기 경로가 비활성화되어 있습니다 (${PROC_TYPE_REGISTRY.writeGateEnvKey}).`,
      );
    }
  }
  private writeUserSeq(): number {
    return Number(this.config.get<string>('POP_META_USER_SEQ') ?? 603);
  }
}
