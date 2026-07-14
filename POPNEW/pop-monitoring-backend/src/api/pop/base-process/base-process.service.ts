import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { runPipeline } from '../meta-crud/meta-crud.pipeline';
import { BASE_PROCESS_REGISTRY } from './base-process.registry';
import { BaseProcessRepository, LookupRow } from './base-process.repository';
import {
  validateMasterRows,
  validateDetailRows,
  MasterSaveRow,
  DetailSaveRow,
} from './dto/save.dto';

export interface SaveBody {
  master?: unknown;
  detail?: unknown;
  selectedProcSeq?: number;
}

@Injectable()
export class BaseProcessService {
  constructor(
    private readonly executor: MetaCrudExecutor,
    private readonly repo: BaseProcessRepository,
    private readonly config: ConfigService,
  ) {}

  async list(procName: string): Promise<Record<string, unknown>[]> {
    const rows = await this.executor.execQuery(
      BASE_PROCESS_REGISTRY,
      'masterList',
      { ProcName: procName ?? '' },
    );
    return [...rows].sort(
      (a, b) =>
        String(a.ProcName).localeCompare(String(b.ProcName)) ||
        Number(a.ProcSeq) - Number(b.ProcSeq),
    );
  }

  async detail(procSeq: number): Promise<Record<string, unknown>[]> {
    const rows = await this.executor.execQuery(
      BASE_PROCESS_REGISTRY,
      'detailList',
      { ProcSeq: Number.isFinite(procSeq) ? procSeq : 0 },
    );
    return [...rows].sort((a, b) =>
      String(a.ProcLocName ?? '').localeCompare(String(b.ProcLocName ?? '')),
    );
  }

  async lookups(): Promise<{ locations: LookupRow[]; procTypes: LookupRow[] }> {
    const [locations, procTypes] = await Promise.all([
      this.repo.listLocations(),
      this.repo.listProcTypes(),
    ]);
    return { locations, procTypes };
  }

  async save(
    body: SaveBody,
  ): Promise<{ ok: boolean; master: unknown; detail: unknown }> {
    this.assertWriteEnabled();
    const master = validateMasterRows(body?.master ?? []);
    const detail = validateDetailRows(body?.detail ?? []);
    const userSeq = this.writeUserSeq();
    const selectedProcSeq = Number(body?.selectedProcSeq ?? 0);

    // 0) 모호한 부모키 조합 선제 거부 (디테일이 있을 때만 — 부모키 특정 필요)
    if (detail.length > 0) {
      const aCount = master.filter((r) => r.WorkingTag === 'A').length;
      const hasMasterDelete = master.some((r) => r.WorkingTag === 'D');
      // 기존 공정 디테일 편집 중 신규 공정(A)까지 한 번에 저장 → 디테일이 새 공정으로 오귀속
      if (selectedProcSeq > 0 && aCount > 0)
        throw new BadRequestException(
          '신규 공정(A)과 기존 공정의 디테일을 한 번에 저장할 수 없습니다 — 신규 공정을 먼저 저장하세요',
        );
      // 신규 공정이 2개 이상 → 디테일 부모를 특정 불가
      if (aCount > 1)
        throw new BadRequestException(
          '신규 공정(A)이 여러 개라 디테일의 부모 공정을 특정할 수 없습니다 — 하나씩 저장하세요',
        );
      // 신규(A)+삭제(D) 혼재 → 흐름 모호
      if (aCount > 0 && hasMasterDelete)
        throw new BadRequestException(
          '신규(A)와 삭제(D) 공정을 디테일과 함께 저장할 수 없습니다 — 흐름을 분리하세요',
        );
    }

    // 1) 마스터 D 포함: FK 순서(디테일 먼저 → 고아 가드 → 마스터 나중)
    if (master.some((r) => r.WorkingTag === 'D')) {
      return this.saveWithMasterDelete(master, detail, selectedProcSeq, userSeq);
    }

    // 2) 기본 흐름(비-D): A/U happy-path의 부모키 스레딩을 선언형 chainPipeline로 재표현.
    //    - 마스터 A: 파이프라인이 채번 ProcSeq(WorkingTag='A')를 export → 디테일에 주입
    //    - selectedProcSeq>0(기존 부모, 마스터 미변경/U): keyBag에 부모키 시드
    //    (D-path·모호부모 가드는 위에서 처리 — 여기 미도달)
    const willMintFromMaster = master.some((r) => r.WorkingTag === 'A');
    const parentDeterminable = selectedProcSeq > 0 || willMintFromMaster;

    // 부모 미확정 + 디테일 존재: 기존 동작 보존(마스터만 실행 후 디테일 거부)
    if (detail.length > 0 && !parentDeterminable) {
      let masterResult: { ok: boolean; rows: Record<string, unknown>[] } | null =
        null;
      if (master.length > 0) {
        masterResult = await this.executor.execWriteChain(
          BASE_PROCESS_REGISTRY,
          'saveMaster',
          master as unknown as Record<string, unknown>[],
          userSeq,
        );
        if (!masterResult.ok)
          return { ok: false, master: masterResult, detail: null };
      }
      return {
        ok: false,
        master: masterResult,
        detail: this.parentUndeterminedDetail(),
      };
    }

    // A/U 키스레딩: selectedProcSeq>0면 부모키 시드, 마스터 A면 파이프라인이 채번 export.
    const seedKeyBag: Record<
      string,
      { scalar?: Record<string, unknown>; rows?: Record<string, unknown>[] }
    > =
      selectedProcSeq > 0
        ? { saveMaster: { scalar: { ProcSeq: selectedProcSeq } } }
        : {};
    const pipe = await runPipeline(
      this.executor,
      BASE_PROCESS_REGISTRY,
      {
        master: master as unknown as Record<string, unknown>[],
        detail: detail as unknown as Record<string, unknown>[],
      },
      userSeq,
      seedKeyBag,
    );
    const masterResult = pipe.results.saveMaster ?? null;
    const detailResult = pipe.results.saveDetail ?? null;
    return { ok: pipe.ok, master: masterResult, detail: detailResult };
  }

  // 마스터 D 흐름: 디테일 먼저 저장 → 남은 디테일 고아 가드 → 마스터 삭제.
  // 실 DB에 물리 FK 없고 삭제 Check SP가 _TPDPOPLocationProc를 지키지 않아 이 서비스가 유일 방어선.
  private async saveWithMasterDelete(
    master: MasterSaveRow[],
    detail: DetailSaveRow[],
    selectedProcSeq: number,
    userSeq: number,
  ): Promise<{ ok: boolean; master: unknown; detail: unknown }> {
    // 1) 디테일 먼저 (있으면) — 부모키 selectedProcSeq 필수(기존 부모 가드 유지)
    let detailResult: { ok: boolean; rows: Record<string, unknown>[] } | null =
      null;
    if (detail.length > 0) {
      if (!(selectedProcSeq > 0))
        return {
          ok: false,
          master: null,
          detail: this.parentUndeterminedDetail(),
        };
      const detailWithParent = detail.map((d) => ({
        ...d,
        ProcSeq: String(selectedProcSeq),
      }));
      detailResult = await this.executor.execWriteChain(
        BASE_PROCESS_REGISTRY,
        'saveDetail',
        detailWithParent as unknown as Record<string, unknown>[],
        userSeq,
      );
      if (!detailResult.ok)
        return { ok: false, master: null, detail: detailResult };
    }

    // 2) 고아 가드 — 디테일 체인 이후, 각 마스터 D 행의 남은 디테일 재확인
    for (const d of master.filter((r) => r.WorkingTag === 'D')) {
      const remaining = await this.executor.execQuery(
        BASE_PROCESS_REGISTRY,
        'detailList',
        { ProcSeq: d.ProcSeq },
      );
      if (remaining.length > 0)
        throw new BadRequestException(
          `공정 삭제 불가 — 생산로케이션 디테일이 ${remaining.length}건 남아있습니다. 디테일을 먼저 삭제하세요`,
        );
    }

    // 3) 마스터 나중
    const masterResult = await this.executor.execWriteChain(
      BASE_PROCESS_REGISTRY,
      'saveMaster',
      master as unknown as Record<string, unknown>[],
      userSeq,
    );
    return {
      ok: detailResult ? detailResult.ok && masterResult.ok : masterResult.ok,
      master: masterResult,
      detail: detailResult,
    };
  }

  private parentUndeterminedDetail(): {
    ok: boolean;
    rows: Record<string, unknown>[];
  } {
    return {
      ok: false,
      rows: [
        {
          Status: -1,
          Result: '부모 공정(ProcSeq) 미확정 — 마스터 저장 또는 선택 필요',
        },
      ],
    };
  }

  private assertWriteEnabled(): void {
    if (
      this.config.get<string>(BASE_PROCESS_REGISTRY.writeGateEnvKey) !== 'true'
    ) {
      throw new ForbiddenException(
        `쓰기 경로가 비활성화되어 있습니다 (${BASE_PROCESS_REGISTRY.writeGateEnvKey}).`,
      );
    }
  }
  private writeUserSeq(): number {
    return Number(this.config.get<string>('POP_META_USER_SEQ') ?? 603);
  }
}
