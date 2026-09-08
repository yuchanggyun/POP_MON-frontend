// app/(protected)/pop/outsourcing/_outsrc/statusRows.ts
// 현황표의 행·열 규칙 — family 별. 순수 함수라 화면과 분리해 테스트한다.
//
// 설계: docs/superpowers/specs/2026-09-07-cp-frame-fab-design.md §7
export type OutsrcFamily = 'boom' | 'frame';

/** 단이 아닌 공정(비파괴·검사)을 모으는 자리 — 표의 맨 아래 「검사」 행 */
export const NO_STEP = 9999;
const MAX_STEP = 6;

/**
 * 구역 열 순서 — **공정 흐름 순**(번호 순이 아니다). 정본은 각 템플릿의 `TemplateItem.ProcNo`.
 * 프레임 106~113 은 예상 번호이며 등록 후 `outsrc_frame/verify_zones.py` 가 대조한다.
 */
export const ZONE_COLUMNS_BY_FAMILY: Record<OutsrcFamily, readonly number[]> = {
  boom: [104, 105, 97, 98, 99, 100, 101, 102, 103],
  frame: [106, 107, 108, 109, 110, 111, 112, 113],
};

/**
 * 붐: `ProcTypeProcNo` 1~6 이 곧 단, 7↑ 는 검사.
 * 프레임: 단이 없다 — 1 이 호기 행이고 2(용접 검사)는 검사 행이다. 붐 규칙을 그대로 쓰면 2단으로 보인다.
 */
export function stepNoFor(family: OutsrcFamily, procNo: number | null | undefined): number {
  if (procNo === null || procNo === undefined) return NO_STEP;
  if (family === 'frame') return procNo === 1 ? 1 : NO_STEP;
  return procNo > MAX_STEP ? NO_STEP : procNo;
}

export function stepLabel(family: OutsrcFamily, step: number): string {
  if (step === NO_STEP) return '검사';
  return family === 'frame' ? '호기' : `${step}단`;
}
