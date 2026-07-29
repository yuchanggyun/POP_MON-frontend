import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MetaCrudExecutor } from '../../pop/meta-crud/meta-crud.executor';
import {
  PD_PROC_TYPE_REGISTRY,
  PD_PROC_TYPE_QUERY_LIMITS,
  PD_PROC_TYPE_WRITE_TAGS,
  PD_PROC_TYPE_CONFLICTING_GATES,
} from './pd-proc-type.registry';
import { validateMasterRows, validateItemRows } from './dto/save.dto';

export interface SaveMasterBody {
  master?: unknown;
}
export interface SaveItemBody {
  item?: unknown;
}

/** SP 결과행의 unknown을 안전하게 문자열로. 객체는 빈 문자열(정렬이 조용히 망가지는 경로 차단). */
export function asText(v: unknown): string {
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'bigint') return String(v);
  return '';
}

@Injectable()
export class PdProcTypeService {
  constructor(
    private readonly executor: MetaCrudExecutor,
    private readonly config: ConfigService,
  ) {}

  /**
   * 공정흐름유형 조회.
   *
   * ★ 원본 `_SPDProcTypeQuery`에 **ORDER BY가 없다**(SP 원문 실측) → 여기서 정렬을 명시한다.
   *   (969는 반대로 SP에 ORDER BY가 있어 재정렬을 금지했다 — 화면마다 다르므로 매번 확인한다)
   */
  async list(q: Record<string, unknown>): Promise<Record<string, unknown>[]> {
    const procTypeName = this.queryText(
      q.procTypeName,
      'procTypeName',
      PD_PROC_TYPE_QUERY_LIMITS.ProcTypeName,
    );

    const rows = await this.executor.execQuery(PD_PROC_TYPE_REGISTRY, 'list', {
      ProcTypeName: procTypeName,
    });

    return [...rows].sort(
      (a, b) =>
        asText(a.ProcTypeName).localeCompare(asText(b.ProcTypeName)) ||
        Number(a.ProcTypeSeq) - Number(b.ProcTypeSeq),
    );
  }

  // ── 저장 ──────────────────────────────────────────────────────────────────

  /**
   * 마스터(공정흐름유형) 저장 — `_SPDProcTypeCheck` → `_SPDProcTypeSave`.
   *
   * ★ 봉투는 **DataBlock1만** 싣는다. Save SP가 DataBlock2도 열지만 스키마 확보용이라
   *   비워야 원본과 같다(ARCH-03 ①). 채우면 로그가 중복된다 — registry 주석 참조.
   *
   * ⚠ `U`는 `_TPDROUItemProcRev.ProcRevName`을 **최대 3,435행** 갱신한다.
   *   이름을 안 바꿔도(Remark만 고쳐도) 실행되고, 가드도 로그도 없다.
   *   그래서 기본 게이트에서 U는 닫혀 있다.
   */
  async saveMaster(
    body: SaveMasterBody,
    sessionUserSeq: number,
  ): Promise<{ ok: boolean; master: unknown }> {
    const allowed = this.allowedWriteTags();
    this.assertSessionUser(sessionUserSeq);
    const rows = validateMasterRows(body?.master ?? [], allowed);
    if (rows.length === 0) return { ok: true, master: { ok: true, rows: [] } };

    const result = await this.executor.execWriteChain(
      PD_PROC_TYPE_REGISTRY,
      'saveMaster',
      rows as unknown as Record<string, unknown>[],
      sessionUserSeq,
    );
    return { ok: result.ok, master: result };
  }

  /**
   * 아이템(유형별 공정 순서) 저장 — `_SPDProcTypeItemCheck` → `_SPDProcTypeItemSave`.
   * 봉투는 **DataBlock2**다(마스터와 다르다).
   *
   * ⚠ 아이템 가드(CheckSeq 937)는 `IsUpdateCheck='1'`이라 **U도 차단**된다 —
   *   마스터 가드(294, `IsUpdateCheck=NULL`)와 정책이 다르므로 복붙 금지.
   */
  async saveItem(
    body: SaveItemBody,
    sessionUserSeq: number,
  ): Promise<{ ok: boolean; item: unknown }> {
    const allowed = this.allowedWriteTags();
    this.assertSessionUser(sessionUserSeq);
    const rows = validateItemRows(body?.item ?? [], allowed);
    if (rows.length === 0) return { ok: true, item: { ok: true, rows: [] } };

    const result = await this.executor.execWriteChain(
      PD_PROC_TYPE_REGISTRY,
      'saveItem',
      rows as unknown as Record<string, unknown>[],
      sessionUserSeq,
    );
    return { ok: result.ok, item: result };
  }

  /**
   * ★ 게이트 = **허용 태그 집합**이다 (ARCH-03 §3 분할 개방).
   *
   * 이 화면은 태그마다 위험 크기가 완전히 달라(A는 969 파급 0 / U는 최대 3,435행 + 가드 없음)
   * 불리언 on/off로 열면 가장 위험한 것까지 함께 열린다.
   *
   *   미설정      → 전부 차단 (기본값)
   *   'A'         → 신규만
   *   'AD'        → 신규·삭제
   *   'ADU'       → 전부 (**U는 사장 별도 결재**)
   *
   * ⚠ `'true'`는 알 수 없는 태그이므로 **전부 차단**된다. 다른 화면 게이트와 형태가
   *   다르다는 점을 실패로 알려 준다(조용히 열리는 것보다 낫다).
   */
  private allowedWriteTags(): readonly string[] {
    const raw = (
      this.config.get<string>(PD_PROC_TYPE_REGISTRY.writeGateEnvKey) ?? ''
    ).trim();
    if (raw === '') {
      throw new ForbiddenException(
        `쓰기 경로가 비활성화되어 있습니다 (${PD_PROC_TYPE_REGISTRY.writeGateEnvKey}). ` +
          `허용 태그를 명시해야 합니다 — 예: 'A', 'AD', 'ADU'.`,
      );
    }

    const tags = raw.toUpperCase().split('');
    const unknown = tags.filter(
      (t) => !(PD_PROC_TYPE_WRITE_TAGS.ALL as readonly string[]).includes(t),
    );
    if (unknown.length > 0) {
      // 'true' 같은 값이 여기로 온다. 조용히 무시하지 않고 설정 오류로 알린다.
      throw new ForbiddenException(
        `${PD_PROC_TYPE_REGISTRY.writeGateEnvKey}='${raw}'는 유효한 태그 집합이 아닙니다 ` +
          `(허용 문자: ${PD_PROC_TYPE_WRITE_TAGS.ALL.join('/')}). ` +
          `이 화면의 게이트는 불리언이 아니라 **태그 집합**입니다.`,
      );
    }

    this.assertNoConflictingGate();
    return [...new Set(tags)];
  }

  /**
   * ★ 145와 969를 **동시에 열 수 없다** (ARCH-03 §2-c).
   *
   * 둘 다 `_TPDROUItemProcRev`에 쓴다. 145는 `UPDATE ... SET ProcRevName`(최대 3,435행),
   * 969는 같은 테이블에 DELETE/UPDATE/INSERT를 전부 한다. 엔진에 파이프라인 전체
   * 트랜잭션이 없어(체인당 독립 커밋) **락 경합이 성립한다.**
   * 문서 경고로 두면 지켜지지 않으므로 코드로 막는다.
   */
  private assertNoConflictingGate(): void {
    for (const key of PD_PROC_TYPE_CONFLICTING_GATES) {
      const v = (this.config.get<string>(key) ?? '').trim();
      if (v !== '') {
        throw new ForbiddenException(
          `${key}가 열려 있어 145 저장을 실행할 수 없습니다. ` +
            `두 화면은 같은 테이블(_TPDROUItemProcRev)에 쓰고 전체 트랜잭션이 없어 ` +
            `동시 개방 시 락 경합이 발생합니다 (ARCH-03). 한 번에 하나만 여십시오.`,
        );
      }
    }
  }

  /**
   * 감사 귀속은 세션 신원으로만 한다 (QA R02-2).
   * 서버 상수 폴백을 두면 로그인하지 않은 쓰기가 실존 사용자 이름으로 `LastUserSeq`에 남는다.
   */
  private assertSessionUser(userSeq: number): void {
    if (!Number.isInteger(userSeq) || userSeq <= 0) {
      throw new ForbiddenException(
        '세션 사용자 정보가 없어 저장할 수 없습니다.',
      );
    }
  }

  /**
   * 쿼리 파라미터는 문자열만 받는다.
   * 배열·객체를 `''`로 뭉개면 SP의 `(@ProcTypeName = '' OR ...)` 분기로 빠져
   * **전 건이 조회되면서 200 OK**가 된다 — 사용자는 "검색이 안 먹었다"고 오인한다.
   */
  private queryText(v: unknown, name: string, max: number): string {
    if (v === undefined || v === null) return '';
    if (typeof v !== 'string') {
      throw new BadRequestException(
        `${name}: 문자열 하나여야 합니다(받은 형태: ${Array.isArray(v) ? 'array' : typeof v})`,
      );
    }
    if (v.length > max) {
      throw new BadRequestException(`${name}: 최대 ${max}자`);
    }
    return v;
  }
}
