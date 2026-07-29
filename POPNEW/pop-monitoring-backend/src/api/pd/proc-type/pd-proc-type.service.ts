import { BadRequestException, Injectable } from '@nestjs/common';
import { MetaCrudExecutor } from '../../pop/meta-crud/meta-crud.executor';
import {
  PD_PROC_TYPE_REGISTRY,
  PD_PROC_TYPE_QUERY_LIMITS,
} from './pd-proc-type.registry';

/** SP 결과행의 unknown을 안전하게 문자열로. 객체는 빈 문자열(정렬이 조용히 망가지는 경로 차단). */
export function asText(v: unknown): string {
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'bigint') return String(v);
  return '';
}

@Injectable()
export class PdProcTypeService {
  constructor(private readonly executor: MetaCrudExecutor) {}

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
