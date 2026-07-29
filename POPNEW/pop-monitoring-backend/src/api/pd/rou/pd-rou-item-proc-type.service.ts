import { ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MetaCrudExecutor } from '../../pop/meta-crud/meta-crud.executor';
import { PD_ROU_ITEM_PROC_TYPE_REGISTRY } from './pd-rou-item-proc-type.registry';
import { buildListQuery, validateSaveRows } from './dto/rou.dto';

export interface SaveBody {
  rows?: unknown;
}

@Injectable()
export class PdRouItemProcTypeService {
  constructor(
    private readonly executor: MetaCrudExecutor,
    private readonly config: ConfigService,
  ) {}

  /**
   * 품목별 공정흐름유형 조회.
   *
   * ★ 재정렬하지 않는다 — 원본 SP에 `ORDER BY C.ItemNo, A.ProcRev`가 있다.
   *   웹에서 다시 정렬하면 품번-차수 순서가 무너져 원본과 다른 화면이 된다.
   *   (공정명등록 3590은 반대로 SP에 ORDER BY가 없어 웹이 정렬을 명시했다 — 화면마다 다르다)
   */
  async list(q: Record<string, unknown>): Promise<Record<string, unknown>[]> {
    return this.executor.execQuery(
      PD_ROU_ITEM_PROC_TYPE_REGISTRY,
      'list',
      buildListQuery(q) as unknown as Record<string, unknown>,
    );
  }

  /**
   * 저장 — Check → Save 단일 체인.
   *
   * 채번은 `_SCOMCreateSeq`가 아니라 Save SP의 `MAX(ProcRev)+` 방식이라
   * 공유 엔진의 DataSeq 채번 계약(ARCH-01)과 무관하다.
   *
   * 감사 귀속은 세션 신원으로만 한다(공정명등록에서 확립한 원칙).
   */
  async save(
    body: SaveBody,
    sessionUserSeq: number,
  ): Promise<{ ok: boolean; result: unknown }> {
    this.assertWriteEnabled();
    if (!Number.isInteger(sessionUserSeq) || sessionUserSeq <= 0) {
      throw new ForbiddenException(
        '세션 사용자 정보가 없어 저장할 수 없습니다.',
      );
    }
    const rows = validateSaveRows(body?.rows ?? []);
    if (rows.length === 0) return { ok: true, result: { ok: true, rows: [] } };

    const result = await this.executor.execWriteChain(
      PD_ROU_ITEM_PROC_TYPE_REGISTRY,
      'save',
      rows as unknown as Record<string, unknown>[],
      sessionUserSeq,
    );
    return { ok: result.ok, result };
  }

  private assertWriteEnabled(): void {
    const key = PD_ROU_ITEM_PROC_TYPE_REGISTRY.writeGateEnvKey;
    if (this.config.get<string>(key) !== 'true') {
      throw new ForbiddenException(
        `쓰기 경로가 비활성화되어 있습니다 (${key}).`,
      );
    }
  }
}
