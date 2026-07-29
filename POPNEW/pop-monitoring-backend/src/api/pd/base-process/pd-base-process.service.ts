import { ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MetaCrudExecutor } from '../../pop/meta-crud/meta-crud.executor';
import { PD_BASE_PROCESS_REGISTRY } from './pd-base-process.registry';
import { PdBaseProcessRepository } from './pd-base-process.repository';
import { validateMasterRows } from './dto/save.dto';

export interface SaveBody {
  master?: unknown;
}

export interface ListRow extends Record<string, unknown> {
  /** 삭제가드 22개 테이블 어디에도 참조되지 않아 삭제 가능한 행인지 (스펙 §8.3) */
  IsDeletable: boolean;
}

/**
 * SP 결과행은 Record<string, unknown>이라 String()에 그대로 넣으면
 * 객체가 '[object Object]'로 뭉개진다(정렬이 조용히 망가지는 경로).
 * 문자열/숫자만 텍스트로 인정하고 나머지는 빈 문자열로 떨어뜨린다.
 */
export function asText(v: unknown): string {
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'bigint') return String(v);
  return '';
}

@Injectable()
export class PdBaseProcessService {
  constructor(
    private readonly executor: MetaCrudExecutor,
    private readonly repo: PdBaseProcessRepository,
    private readonly config: ConfigService,
  ) {}

  /**
   * 공정명 조회.
   * 원본 `_SPDBaseProcessQuery`는 ORDER BY가 없다(실측 §8.2) → 여기서 정렬을 명시한다.
   * withDeletable=false로 부르면 삭제가드 조회(0.3s)를 건너뛴다.
   */
  async list(procName: string, withDeletable = true): Promise<ListRow[]> {
    const rows = await this.executor.execQuery(
      PD_BASE_PROCESS_REGISTRY,
      'masterList',
      { ProcName: procName ?? '' },
    );

    const guarded = withDeletable
      ? await this.repo.listGuardedProcSeqs()
      : null;

    return [...rows]
      .sort(
        (a, b) =>
          asText(a.ProcName).localeCompare(asText(b.ProcName)) ||
          Number(a.ProcSeq) - Number(b.ProcSeq),
      )
      .map((r) => ({
        ...r,
        // guarded를 못 구한 경우(withDeletable=false)는 보수적으로 false —
        // "삭제 가능"이라고 잘못 알려 헛클릭을 유도하는 것보다 낫다.
        IsDeletable: guarded ? !guarded.has(Number(r.ProcSeq)) : false,
      }));
  }

  /**
   * 저장. 단일 체인 Check → Save.
   * 실행 순서 근거(§8.1): ServiceSeq 3049.Method2 → OrderSeq1=Check(3050.M3), OrderSeq2=Save(3050.M2)
   *
   * POP판(2003570)과 달리 디테일 그리드가 없어 부모키 주입·고아 가드·모호부모 판정이 전부 불필요하다.
   * 삭제 거부는 SP(_SCOMCodeDeleteCheck)가 Status!=0으로 돌려주고 executor가 롤백한다 —
   * 서비스가 따로 막지 않는다(원본 동작 충실). UI 예방은 list의 IsDeletable이 담당.
   */
  async save(
    body: SaveBody,
    sessionUserSeq: number,
  ): Promise<{ ok: boolean; master: unknown }> {
    this.assertWriteEnabled();
    // 감사 귀속은 세션 신원으로만 한다 (QA R02-2). 서버 상수 폴백을 두면
    // 로그인하지 않은 쓰기가 실존 사용자 이름으로 기록된다.
    if (!Number.isInteger(sessionUserSeq) || sessionUserSeq <= 0) {
      throw new ForbiddenException(
        '세션 사용자 정보가 없어 저장할 수 없습니다.',
      );
    }
    const master = validateMasterRows(body?.master ?? []);
    if (master.length === 0)
      return { ok: true, master: { ok: true, rows: [] } };

    const result = await this.executor.execWriteChain(
      PD_BASE_PROCESS_REGISTRY,
      'saveMaster',
      master as unknown as Record<string, unknown>[],
      sessionUserSeq,
    );
    return { ok: result.ok, master: result };
  }

  private assertWriteEnabled(): void {
    if (
      this.config.get<string>(PD_BASE_PROCESS_REGISTRY.writeGateEnvKey) !==
      'true'
    ) {
      throw new ForbiddenException(
        `쓰기 경로가 비활성화되어 있습니다 (${PD_BASE_PROCESS_REGISTRY.writeGateEnvKey}).`,
      );
    }
  }

  // ※ env 기반 `writeUserSeq()`는 제거했다 (QA R01 #9 → R02-2).
  //   `POP_META_USER_SEQ` 기본값 603은 실존 사용자(_TCAUser 확인)라, 인증 없는 쓰기가
  //   그 사람 이름으로 `LastUserSeq`에 남는 **감사 귀속 위조**가 된다.
  //   userSeq는 이제 `PopSessionGuard`가 검증한 세션에서만 온다.
}
