import { ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { BASE_PROCESS_REGISTRY } from './base-process.registry';
import { BaseProcessRepository, LookupRow } from './base-process.repository';
import { validateMasterRows, validateDetailRows } from './dto/save.dto';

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

    // 1) 마스터 저장 (dirty 있을 때만) → 채번 ProcSeq 확보
    let parentProcSeq = Number(body?.selectedProcSeq ?? 0);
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
      // A행이면 응답에서 채번 ProcSeq 추출 (Save가 반영한 값)
      const savedA = masterResult.rows.find(
        (r) => String(r.WorkingTag) === 'A' && Number(r.ProcSeq) > 0,
      );
      if (savedA) parentProcSeq = Number(savedA.ProcSeq);
    }

    // 2) 디테일: 부모키(ProcSeq 문자열) 주입 후 저장
    if (detail.length > 0) {
      if (!(parentProcSeq > 0))
        return {
          ok: false,
          master: masterResult,
          detail: {
            ok: false,
            rows: [
              {
                Status: -1,
                Result:
                  '부모 공정(ProcSeq) 미확정 — 마스터 저장 또는 선택 필요',
              },
            ],
          },
        };
      const detailWithParent = detail.map((d) => ({
        ...d,
        ProcSeq: String(parentProcSeq),
      }));
      const detailResult = await this.executor.execWriteChain(
        BASE_PROCESS_REGISTRY,
        'saveDetail',
        detailWithParent as unknown as Record<string, unknown>[],
        userSeq,
      );
      return {
        ok: masterResult ? masterResult.ok && detailResult.ok : detailResult.ok,
        master: masterResult,
        detail: detailResult,
      };
    }
    return { ok: masterResult?.ok ?? true, master: masterResult, detail: null };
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
