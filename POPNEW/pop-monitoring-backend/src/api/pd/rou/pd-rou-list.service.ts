import { BadRequestException, Injectable } from '@nestjs/common';
import { MetaCrudExecutor } from '../../pop/meta-crud/meta-crud.executor';
import { assertInt32 } from '../../pop/meta-crud/numeric-range.util';
import {
  PD_ROU_ITEM_PROC_MAT_LIST_REGISTRY,
  PD_ROU_ITEM_PROC_WC_LIST_REGISTRY,
} from './pd-rou-list.registry';

/** SP 결과행의 unknown을 안전하게 문자열로(정렬용). 객체는 빈 문자열. */
export function asText(v: unknown): string {
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'bigint') return String(v);
  return '';
}

/**
 * 쿼리 파라미터는 문자열만 받는다.
 * 배열·객체를 `''`로 뭉개면 SP의 `(@X = '' OR ...)` 분기로 빠져 **전 건이 200 OK로** 나온다.
 * 사용자는 "검색이 안 먹었다"고 오인한다 — 조용히 틀리느니 400이 낫다.
 */
function text(v: unknown, name: string, max: number): string {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') {
    throw new BadRequestException(
      `${name}: 문자열 하나여야 합니다(받은 형태: ${Array.isArray(v) ? 'array' : typeof v})`,
    );
  }
  if (v.length > max) throw new BadRequestException(`${name}: 최대 ${max}자`);
  return v;
}

/** 미지정이면 0(=SP가 조건 미적용으로 해석). 지정 시 INT32 범위 검증(전사 표준 유틸). */
function int(v: unknown, name: string): number {
  if (v === undefined || v === null || v === '') return 0;
  if (typeof v !== 'string' && typeof v !== 'number') {
    throw new BadRequestException(`${name}: 정수여야 합니다`);
  }
  return assertInt32(Number(v), name);
}

@Injectable()
export class PdRouListService {
  constructor(private readonly executor: MetaCrudExecutor) {}

  /**
   * 제품별공정별소요자재조회 (5402).
   * ★ SP가 `ORDER BY B.ItemNo, A.BOMRev, A.ProcRev, M.ProcNo`로 정렬한다 → **재정렬 금지**.
   *   품번-차수-공정번호 순서가 업무 의미를 갖는다.
   */
  async matList(
    q: Record<string, unknown>,
  ): Promise<Record<string, unknown>[]> {
    return this.executor.execQuery(PD_ROU_ITEM_PROC_MAT_LIST_REGISTRY, 'list', {
      FactUnit: int(q.factUnit, 'factUnit'),
      UMItemClass: int(q.itemClassSeq, 'itemClassSeq'),
      ProcSeq: int(q.procSeq, 'procSeq'),
      BOMRev: text(q.bomRev, 'bomRev', 2), // nchar(2)
      ProcRev: int(q.procRev, 'procRev'), // ★ 여기선 int (5403은 nchar(2))
      ItemName: text(q.itemName, 'itemName', 100),
      ItemNo: text(q.itemNo, 'itemNo', 100),
      Spec: text(q.spec, 'spec', 100),
      MatItemName: text(q.matItemName, 'matItemName', 100),
      MatItemNo: text(q.matItemNo, 'matItemNo', 100),
      MatSpec: text(q.matSpec, 'matSpec', 100),
      AssetSeq: int(q.assetSeq, 'assetSeq'),
    });
  }

  /**
   * 제품별공정별워크센터조회 (5403).
   * ★ SP에 `ORDER BY`가 **없다** → 여기서 정렬을 명시한다(5402와 정반대).
   */
  async wcList(q: Record<string, unknown>): Promise<Record<string, unknown>[]> {
    const rows = await this.executor.execQuery(
      PD_ROU_ITEM_PROC_WC_LIST_REGISTRY,
      'list',
      {
        FactUnit: int(q.factUnit, 'factUnit'),
        UMItemClass: int(q.itemClassSeq, 'itemClassSeq'),
        ProcSeq: int(q.procSeq, 'procSeq'),
        SMWorkcenterType: int(q.workCenterType, 'workCenterType'),
        WorkCenterSeq: int(q.workCenterSeq, 'workCenterSeq'),
        ProcRev: text(q.procRev, 'procRev', 2), // ★ 여기선 nchar(2)
        BOMRev: text(q.bomRev, 'bomRev', 20), // ★ 여기선 nvarchar(20)
        ItemSeq: int(q.itemSeq, 'itemSeq'),
        ItemName: text(q.itemName, 'itemName', 100),
        ItemNo: text(q.itemNo, 'itemNo', 100),
        Spec: text(q.spec, 'spec', 100),
        IsNotReg: text(q.isNotReg, 'isNotReg', 1) === '1' ? '1' : '0',
      },
    );

    return [...rows].sort(
      (a, b) =>
        asText(a.ItemNo).localeCompare(asText(b.ItemNo)) ||
        asText(a.ProcRev).localeCompare(asText(b.ProcRev)) ||
        Number(a.ProcNo ?? 0) - Number(b.ProcNo ?? 0),
    );
  }
}
