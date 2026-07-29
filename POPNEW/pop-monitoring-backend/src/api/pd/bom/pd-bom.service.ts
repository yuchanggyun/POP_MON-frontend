import { Injectable } from '@nestjs/common';
import { MetaCrudExecutor } from '../../pop/meta-crud/meta-crud.executor';
import {
  PD_BOM_LIST_REGISTRY,
  PD_BOM_REVERS_REGISTRY,
  PD_BOM_SUMMARIZED_REGISTRY,
  PD_BOM_SUMMARIZED_EVDM_REGISTRY,
  PD_BOM_PLAN_ORDER_QTY_REGISTRY,
  PD_BOM_SUMMARIZED_EBOM_REGISTRY,
} from './pd-bom.registry';
import {
  buildBomListQuery,
  buildBomReversQuery,
  buildBomSummarizedQuery,
  buildBomPlanOrderQtyQuery,
  buildBomEbomQuery,
} from './dto/query.dto';

/** SP 결과행의 unknown 값을 안전하게 문자열로 (정렬용). 객체는 빈 문자열로 떨어뜨린다. */
export function asText(v: unknown): string {
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'bigint') return String(v);
  return '';
}

@Injectable()
export class PdBomService {
  constructor(private readonly executor: MetaCrudExecutor) {}

  /**
   * BOM조회 (3281).
   * 원본 `_SPDBOMListQuery`에 **ORDER BY가 없다**(SP 원문 실측) → 여기서 정렬을 명시한다.
   * 원본 화면은 그리드가 임의 순서를 그대로 보여주지만, 웹에서 매 호출 순서가 흔들리면
   * 사용자가 "목록이 바뀐다"고 오인한다. 정렬은 표시 안정화이며 행 집합은 동일하다.
   */
  async list(q: Record<string, unknown>): Promise<Record<string, unknown>[]> {
    const rows = await this.executor.execQuery(
      PD_BOM_LIST_REGISTRY,
      'list',
      buildBomListQuery(q) as unknown as Record<string, unknown>,
    );
    return [...rows].sort(
      (a, b) =>
        asText(a.ItemNameTree).localeCompare(asText(b.ItemNameTree)) ||
        asText(a.ItemNoTree).localeCompare(asText(b.ItemNoTree)),
    );
  }

  /**
   * BOM역전개조회 (963).
   * ★ SP가 `ORDER BY A.TextLevel`로 **트리 순서**를 만든다 → 재정렬 금지.
   *   여기서 다시 정렬하면 부모-자식 계층이 무너져 원본과 다른 화면이 된다.
   */
  async revers(q: Record<string, unknown>): Promise<Record<string, unknown>[]> {
    return this.executor.execQuery(
      PD_BOM_REVERS_REGISTRY,
      'list',
      buildBomReversQuery(q) as unknown as Record<string, unknown>,
    );
  }

  /**
   * Summarized BOM조회 (964).
   * ★ SP가 `ORDER BY A.BOMLevelText`로 레벨 순서를 만든다 → 재정렬 금지(위와 동일 이유).
   * 내부에서 `_SPDBOMSpread`로 BOM을 전개하므로 무거운 조회다 — 프론트에서 로딩 표시 필요.
   */
  async summarized(
    q: Record<string, unknown>,
  ): Promise<Record<string, unknown>[]> {
    return this.executor.execQuery(
      PD_BOM_SUMMARIZED_REGISTRY,
      'list',
      buildBomSummarizedQuery(q) as unknown as Record<string, unknown>,
    );
  }

  /**
   * Summarized BOM조회_evdm (2002937).
   * 표준판(964)과 입력은 같지만 SP·ServiceSeq가 별개다.
   * ★ SP `ORDER BY A.BOMLevelText` → 재정렬 금지.
   */
  async summarizedEvdm(
    q: Record<string, unknown>,
  ): Promise<Record<string, unknown>[]> {
    return this.executor.execQuery(
      PD_BOM_SUMMARIZED_EVDM_REGISTRY,
      'list',
      buildBomSummarizedQuery(q) as unknown as Record<string, unknown>,
    );
  }

  /**
   * 생산계획별 발주량산정 BOM조회_evdm (2003227).
   * 위 화면보다 입력이 2개 많다 — `DateFr nchar(6)`, `FactUnit int`.
   * ★ SP `ORDER BY A.BOMLevelText` → 재정렬 금지.
   */
  async planOrderQty(
    q: Record<string, unknown>,
  ): Promise<Record<string, unknown>[]> {
    return this.executor.execQuery(
      PD_BOM_PLAN_ORDER_QTY_REGISTRY,
      'list',
      buildBomPlanOrderQtyQuery(q) as unknown as Record<string, unknown>,
    );
  }

  /**
   * Summarized 설계BOM조회_evdm (2003393).
   * ★★ 입력 봉투가 **DataBlock2**다. DataBlock1로 보내면 조건이 NULL → 200 OK로 0건.
   * ★ SP `ORDER BY A.BOMLevelText` → 재정렬 금지.
   */
  async summarizedEbom(
    q: Record<string, unknown>,
  ): Promise<Record<string, unknown>[]> {
    return this.executor.execQuery(
      PD_BOM_SUMMARIZED_EBOM_REGISTRY,
      'list',
      buildBomEbomQuery(q) as unknown as Record<string, unknown>,
    );
  }
}
