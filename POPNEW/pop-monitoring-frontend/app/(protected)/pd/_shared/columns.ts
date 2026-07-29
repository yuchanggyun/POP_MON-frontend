// app/(protected)/pd/_shared/columns.ts
// 화면 config JSON(`screen-config/pd-meta/*.json`)의 그리드 정의 → 표시 컬럼 스펙.
//
// config 는 운영 메타DB(ERP-DB-MAIN / EVDMCommon)에서 추출한 것이라
// **컬럼 한글명이 원본 화면과 같다**. 손으로 캡션을 다시 짜면 원본과 어긋난다.
//
// ⚠ 그리드 정의에 있는 컬럼이 SP 출력에 없을 수 있다(원본에도 있는 dead 컬럼).
//   그래서 여기서 만든 컬럼 목록은 **캡션 사전**으로 쓰고, 실제 표시 컬럼은
//   응답 행의 키와 교집합을 낸다(QueryScreen 이 담당).

import type { ColumnSpec, ScreenSpec } from "./types";

interface ConfigColumn {
  col: number;
  title: string;
  dataField: string;
  cellType: number;
  hidden: boolean;
}
interface ConfigGrid {
  name: string;
  columns: ConfigColumn[];
}
interface ScreenConfigShape {
  grids?: ConfigGrid[];
}

/** cellType 1 = 숫자 → 우측 정렬. 나머지는 좌측. (types.ts ScreenColumn 주석 기준) */
function alignOf(cellType: number): "left" | "right" {
  return cellType === 1 ? "right" : "left";
}

/**
 * config 의 그리드에서 컬럼 스펙을 뽑는다.
 *
 * @param gridName 특정 그리드만 쓸 때 지정(화면에 그리드가 여러 개인 경우).
 *                 미지정이면 전 그리드를 합친다 — 캡션 사전 용도라 중복은 먼저 나온 것을 쓴다.
 * @param includeHidden 원본에서 hidden 인 컬럼도 포함할지. 기본 false(원본 화면과 동일하게 감춘다).
 */
export function columnsFromConfig(
  config: unknown,
  gridName?: string,
  includeHidden = false,
): ColumnSpec[] {
  const grids = (config as ScreenConfigShape)?.grids ?? [];
  const target = gridName ? grids.filter((g) => g.name === gridName) : grids;

  const seen = new Set<string>();
  const out: ColumnSpec[] = [];
  for (const grid of target) {
    for (const c of grid.columns ?? []) {
      if (!c.dataField) continue;
      if (!includeHidden && c.hidden) continue;
      if (seen.has(c.dataField)) continue;
      seen.add(c.dataField);
      out.push({
        key: c.dataField,
        caption: c.title || c.dataField,
        align: alignOf(c.cellType),
      });
    }
  }
  return out;
}

/**
 * 실제 표시 컬럼 = 선언 컬럼(응답에 존재하는 것) + 선언에 없던 응답 컬럼.
 *
 * ★ 선언에 없는 컬럼을 버리지 않는다. SP가 컬럼을 하나 늘렸는데 화면이 조용히 빠뜨리면
 *   아무도 모른다 — 캡션이 영문 원명으로 나오더라도 보이는 편이 낫다.
 * ★ 선언 컬럼 중 응답에 없는 것은 뺀다. 원본 그리드 정의에는 SP가 내보내지 않는
 *   dead 컬럼이 섞여 있어(원본 화면에도 빈 칸으로 남는다) 그대로 두면 빈 열이 늘어선다.
 */
export function resolveColumns(
  spec: Pick<ScreenSpec, "columns">,
  rows: readonly Record<string, unknown>[],
): ColumnSpec[] {
  const keys = new Set<string>();
  for (const r of rows) for (const k of Object.keys(r)) keys.add(k);

  const declared = (spec.columns ?? []).filter((c) => keys.has(c.key));
  const declaredKeys = new Set(declared.map((c) => c.key));
  const extra: ColumnSpec[] = [...keys]
    .filter((k) => !declaredKeys.has(k))
    .map((k) => ({ key: k, caption: k, align: "left" as const }));

  return [...declared, ...extra];
}
