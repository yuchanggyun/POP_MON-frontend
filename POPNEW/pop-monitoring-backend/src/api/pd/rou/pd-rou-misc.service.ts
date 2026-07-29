import { BadRequestException, Injectable } from '@nestjs/common';
import { MetaCrudExecutor } from '../../pop/meta-crud/meta-crud.executor';
import { assertInt32 } from '../../pop/meta-crud/numeric-range.util';
import {
  PD_ROU_FACT_UNIT_ITEM_REGISTRY,
  PD_BOM_AUTHORITY_REGISTRY,
  PD_ROU_ITEM_PROC_WC_SINGLE_REGISTRY,
} from './pd-rou-misc.registry';

/** SP 결과행의 unknown을 안전하게 문자열로(정렬용). 객체는 빈 문자열. */
export function asText(v: unknown): string {
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'bigint') return String(v);
  return '';
}

/**
 * 쿼리 파라미터는 문자열만 받는다.
 * 배열·객체를 `''`로 뭉개면 SP의 `(@X = '' OR ...)` 분기로 빠져 전 건이 200 OK로 나온다.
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

function int(v: unknown, name: string): number {
  if (v === undefined || v === null || v === '') return 0;
  if (typeof v !== 'string' && typeof v !== 'number') {
    throw new BadRequestException(`${name}: 정수여야 합니다`);
  }
  return assertInt32(Number(v), name);
}

@Injectable()
export class PdRouMiscService {
  constructor(private readonly executor: MetaCrudExecutor) {}

  /**
   * 생산사업장별생산품목등록 (970) 조회.
   * ★ SP에 `ORDER BY`가 없다 → 여기서 정렬을 명시한다.
   */
  async factUnitItem(
    q: Record<string, unknown>,
  ): Promise<Record<string, unknown>[]> {
    const rows = await this.executor.execQuery(
      PD_ROU_FACT_UNIT_ITEM_REGISTRY,
      'list',
      {
        FactUnit: int(q.factUnit, 'factUnit'),
        ItemClass: int(q.itemClass, 'itemClass'),
        ItemName: text(q.itemName, 'itemName', 100),
        ItemNo: text(q.itemNo, 'itemNo', 100),
        Spec: text(q.spec, 'spec', 100),
        PlanYear: text(q.planYear, 'planYear', 4),
      },
    );
    return [...rows].sort(
      (a, b) =>
        Number(a.FactUnit ?? 0) - Number(b.FactUnit ?? 0) ||
        asText(a.ItemNo).localeCompare(asText(b.ItemNo)),
    );
  }

  /**
   * BOM 권한 조회 입력 — 세 분기가 **같은 봉투 스키마**를 쓴다(SP `WITH` 절 하나).
   * 분기별로 무시되는 필드가 있을 뿐이라(예: `G`는 `DeptSeq`를 안 봄) 조립은 공통이다.
   * ⚠ `ItemName`은 nvarchar(200)다(다른 화면은 100).
   */
  private bomAuthorityFields(q: Record<string, unknown>) {
    return {
      DeptName: text(q.deptName, 'deptName', 100),
      DeptSeq: int(q.deptSeq, 'deptSeq'),
      ItemName: text(q.itemName, 'itemName', 200), // ★ 200
      ItemNo: text(q.itemNo, 'itemNo', 100),
      Spec: text(q.spec, 'spec', 100),
      ItemClass: int(q.itemClass, 'itemClass'),
      AssetSeq: int(q.assetSeq, 'assetSeq'),
      ItemSeq: int(q.itemSeq, 'itemSeq'),
    };
  }

  /**
   * 권한 등록된 **부서** 목록 (tag `D` · 4960 좌측 그리드).
   * 출력 3컬럼(DeptSeq, DeptName, DeptOldSeq). `@ItemSeq` 외 필터는 SP가 무시한다.
   * ★ SP에 `ORDER BY`가 없다 → 여기서 정렬을 명시한다.
   */
  async bomAuthorityDepts(
    q: Record<string, unknown>,
  ): Promise<Record<string, unknown>[]> {
    const rows = await this.executor.execQuery(
      PD_BOM_AUTHORITY_REGISTRY,
      'deptList',
      this.bomAuthorityFields(q),
    );
    return [...rows].sort((a, b) =>
      asText(a.DeptName).localeCompare(asText(b.DeptName)),
    );
  }

  /**
   * 권한 등록된 **품목** 목록 (tag `I` · 4959 좌측 그리드).
   * `_TPDBOMDeptAuthority`를 조인하므로 **권한이 있는 것만** 나온다.
   */
  async bomAuthorityItems(
    q: Record<string, unknown>,
  ): Promise<Record<string, unknown>[]> {
    const rows = await this.executor.execQuery(
      PD_BOM_AUTHORITY_REGISTRY,
      'itemList',
      this.bomAuthorityFields(q),
    );
    return [...rows].sort((a, b) =>
      asText(a.ItemNo).localeCompare(asText(b.ItemNo)),
    );
  }

  /**
   * **전체 품목 후보** (tag `G` · 추가 대상 선택용).
   * ⚠ 권한 테이블을 **타지 않는다**(`_TDAItem` 직접) — "권한 목록"이 아니다. 혼동 금지.
   *   `DeptSeq`를 넘겨도 무시된다(SP에 그 조건이 없다).
   */
  async bomAuthorityCandidates(
    q: Record<string, unknown>,
  ): Promise<Record<string, unknown>[]> {
    const rows = await this.executor.execQuery(
      PD_BOM_AUTHORITY_REGISTRY,
      'candidateList',
      this.bomAuthorityFields(q),
    );
    return [...rows].sort((a, b) =>
      asText(a.ItemNo).localeCompare(asText(b.ItemNo)),
    );
  }

  /**
   * 제품별공정별워크센터(간편) (6611) 조회.
   * ★ SP가 `ORDER BY M.FactUnit, C.ItemName, C.ItemNo, B.ProcNo`로 정렬한다 → **재정렬 금지**.
   * ⚠ 입력 철자가 `WorkcenterSeq`(소문자 c)다 — 5403의 `WorkCenterSeq`와 다르다.
   */
  async wcSingle(
    q: Record<string, unknown>,
  ): Promise<Record<string, unknown>[]> {
    return this.executor.execQuery(
      PD_ROU_ITEM_PROC_WC_SINGLE_REGISTRY,
      'list',
      {
        FactUnit: int(q.factUnit, 'factUnit'),
        UMItemClass: int(q.itemClassSeq, 'itemClassSeq'),
        ItemName: text(q.itemName, 'itemName', 100),
        ItemNo: text(q.itemNo, 'itemNo', 100),
        Spec: text(q.spec, 'spec', 100),
        AssyItemName: text(q.assyItemName, 'assyItemName', 100),
        AssyItemNo: text(q.assyItemNo, 'assyItemNo', 100),
        AssySpec: text(q.assySpec, 'assySpec', 100),
        ProcTypeSeq: int(q.procTypeSeq, 'procTypeSeq'),
        ProcSeq: int(q.procSeq, 'procSeq'),
        SMWorkcenterType: int(q.workCenterType, 'workCenterType'),
        WorkcenterSeq: int(q.workCenterSeq, 'workCenterSeq'), // ★ 소문자 c
      },
    );
  }
}
