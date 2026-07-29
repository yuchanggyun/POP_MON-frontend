import { BadRequestException, Injectable } from '@nestjs/common';
import { MetaCrudExecutor } from '../../pop/meta-crud/meta-crud.executor';
import { assertInt32 } from '../../pop/meta-crud/numeric-range.util';
import {
  PD_PROC_TYPE_EVDM_REGISTRY,
  PD_PROC_TYPE_EVDM_QUERY_LIMITS,
} from './pd-proc-type-evdm.registry';

/** SP 결과행의 unknown을 안전하게 문자열로. 객체는 빈 문자열(정렬이 조용히 망가지는 경로 차단). */
export function asText(v: unknown): string {
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'bigint') return String(v);
  return '';
}

/**
 * 공정흐름유형등록_evdm (2002658) — **조회 전용**.
 *
 * 마스터는 표준 145와 같은 SP·서비스를 타고, 디테일만 EVDM 확장 SP를 탄다.
 * 상세 근거는 registry 주석을 볼 것(여기서 복제하지 않는다).
 */
@Injectable()
export class PdProcTypeEvdmService {
  constructor(private readonly executor: MetaCrudExecutor) {}

  /**
   * 마스터(공정흐름유형) 조회.
   * ★ `_SPDProcTypeQuery`에 ORDER BY가 없다 → 여기서 정렬을 명시한다(표준 145와 동일 처리).
   */
  async list(q: Record<string, unknown>): Promise<Record<string, unknown>[]> {
    const rows = await this.executor.execQuery(
      PD_PROC_TYPE_EVDM_REGISTRY,
      'list',
      {
        ProcTypeName: this.queryText(
          q.procTypeName,
          'procTypeName',
          PD_PROC_TYPE_EVDM_QUERY_LIMITS.ProcTypeName,
        ),
      },
    );
    return [...rows].sort(
      (a, b) =>
        asText(a.ProcTypeName).localeCompare(asText(b.ProcTypeName)) ||
        Number(a.ProcTypeSeq) - Number(b.ProcTypeSeq),
    );
  }

  /**
   * 디테일(유형별 공정 순서 + EVDM 확장 컬럼) 조회.
   *
   * ★ 재정렬하지 **않는다** — SP에 `ORDER BY A.ProcNo, B.ProcName`이 있다.
   *   공정번호 순서가 업무 의미를 가지므로 웹에서 다시 정렬하면 원본과 다른 화면이 된다.
   *
   * `procTypeSeq`는 필수다. 없이 부르면 SP가 `@ProcTypeSeq = NULL`로 전 건을 훑는 것이 아니라
   * 조건 불일치로 0건을 주는데, 사용자에겐 "데이터가 없다"로 보여 원인을 알 수 없다 → 400으로 막는다.
   */
  async detail(q: Record<string, unknown>): Promise<Record<string, unknown>[]> {
    const procTypeSeq = this.queryInt(q.procTypeSeq, 'procTypeSeq');
    if (procTypeSeq <= 0) {
      throw new BadRequestException('procTypeSeq: 필수(양의 정수)입니다');
    }
    return this.executor.execQuery(PD_PROC_TYPE_EVDM_REGISTRY, 'detail', {
      ProcTypeSeq: procTypeSeq,
    });
  }

  /** 쿼리스트링은 배열·객체로 올 수 있다. `''`로 뭉개면 조건이 조용히 빠진다 → 400. */
  private queryText(v: unknown, name: string, max: number): string {
    if (v === undefined || v === null) return '';
    if (typeof v !== 'string') {
      throw new BadRequestException(
        `${name}: 문자열 하나여야 합니다(받은 형태: ${Array.isArray(v) ? 'array' : typeof v})`,
      );
    }
    if (v.length > max) throw new BadRequestException(`${name}: 최대 ${max}자`);
    return v;
  }

  private queryInt(v: unknown, name: string): number {
    if (v === undefined || v === null || v === '') return 0;
    if (typeof v !== 'string' && typeof v !== 'number') {
      throw new BadRequestException(`${name}: 정수여야 합니다`);
    }
    return assertInt32(Number(v), name);
  }
}
