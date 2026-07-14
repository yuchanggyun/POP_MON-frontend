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

    // 2) 마스터 D: 마스터 Save가 master+Item만 ProcTypeSeq JOIN 계단삭제(recon §7-6).
    //    ⚠ 마스터 Save SP는 Sub를 손대지 않음(Task 7 실증) → 삭제된 Item의 Sub가 고아로 남음.
    //    따라서 saveMaster 직후 saveSub reconcile을 강제 호출 → SubSave_POP 전역 고아삭제로 같은
    //    사이클 내에 정리(빈 페이로드는 실행기가 SubSave를 스킵하므로 Serl=0 센티넬로 강제).
    if (hasMasterDelete) {
      const masterResult = await this.executor.execWriteChain(
        PROC_TYPE_REGISTRY,
        'saveMaster',
        master as unknown as Record<string, unknown>[],
        userSeq,
      );
      if (!masterResult.ok)
        return { ok: false, results: { saveMaster: masterResult } };
      const subResult = await this.reconcileSub([], userSeq);
      return {
        ok: masterResult.ok && subResult.ok,
        results: { saveMaster: masterResult, saveSub: subResult },
      };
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

    // 4) A/U 흐름: 선언형 파이프라인(saveMaster→saveItem) + 서비스 saveSub reconcile.
    //    - 마스터 A: 파이프라인이 채번 ProcTypeSeq를 export → Item에 int 주입
    //    - selectedProcTypeSeq>0(기존 부모, 마스터 미변경/U): keyBag에 부모키 시드
    //    - Serl 피드포워드: saveItem 출력행이 채번 Serl을 행별 echo(ItemCheck SP L434-440: SET Serl=@Serl+DataSeq
    //      → SELECT * FROM #temp)한다. 서비스가 그 출력행에서 자원 6컬럼을 투영하되 D행은 제외(재삽입 방지).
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

    // saveItem이 돌았으면(디테일 존재) Sub를 reconcile. D행 제외 투영으로 재삽입 방지 +
    // 전량-D면 빈 투영 → 센티넬이 전역 고아삭제만 트리거.
    let subResult: WriteChainResult | null = null;
    if (pipe.ok && detail.length > 0 && pipe.results.saveItem) {
      const itemOut = pipe.results.saveItem.rows ?? [];
      const subPayload = itemOut
        .filter((r) => str(r.WorkingTag) !== 'D')
        .map((r) => this.projectResource(r));
      subResult = await this.reconcileSub(subPayload, userSeq);
    }

    return {
      ok: pipe.ok && (subResult ? subResult.ok : true),
      results: {
        saveMaster: pipe.results.saveMaster ?? null,
        saveItem: pipe.results.saveItem ?? null,
        saveSub: subResult,
      },
    };
  }

  /** saveItem 출력행 → Sub 자원 6컬럼 투영(Serl 포함). WorkingTag는 SubSave가 미사용. */
  private projectResource(r: Record<string, unknown>): Record<string, unknown> {
    const cols = [
      'ProcTypeSeq',
      'Serl',
      'BizUnit',
      'WC',
      'TimeUnit',
      'StdWorkTime',
    ];
    const out: Record<string, unknown> = {};
    for (const c of cols) if (c in r) out[c] = r[c];
    return out;
  }

  /**
   * saveSub 체인 실행. SubSave_POP 상단 전역 고아삭제(L36-38: Item에 없는 Sub DELETE)는
   * temp 내용과 무관하게 실행되나, 실행기의 K-WF 후속생략(직전출력 0행이면 SubSave 스킵)
   * 때문에 빈 페이로드로는 SubSave가 안 돈다 → Serl=0 센티넬 1행으로 강제.
   * 센티넬은 UPDATE/INSERT 양쪽 `ISNULL(Serl,0)>0` 가드에 걸려 부작용 0(순수 고아삭제 트리거).
   */
  private async reconcileSub(
    rows: Record<string, unknown>[],
    userSeq: number,
  ): Promise<WriteChainResult> {
    const input = rows.length > 0 ? rows : [{ WorkingTag: 'U', Serl: 0 }];
    return this.executor.execWriteChain(
      PROC_TYPE_REGISTRY,
      'saveSub',
      input,
      userSeq,
    );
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
