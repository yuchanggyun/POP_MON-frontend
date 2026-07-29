// src/common/utils/snapshot-cap.util.ts
//
// ★ S-10 — 단일 스냅샷 조회의 "상한 도달" 판정과 총건수 표기 규칙.
//
// 규칙은 짧지만 어기기 쉬워서 한 곳에 모아 두고 화면들이 공유한다.
//   1. 상한(TOP N)은 **SQL이 건다.** 앱이 잘라놓고 상한이라 부르지 않는다.
//   2. 상한에 닿았으면 총건수는 **알 수 없다.** 추정치를 만들지 않는다.
//   3. 상한에 닿았으면 합계도 **부분합계**다. 총계인 척하지 않는다.
//
// 2·3을 지키지 않으면 화면이 "총 20,000건"이라고 단정한다 — 실제로는 그 이상인데도.

export interface SnapshotCap {
  /** SQL `TOP N` 상한에 도달했는가 */
  atCap: boolean;
  /**
   * 총건수. `atCap=true`면 **null(=알 수 없음)**.
   * 호출부는 null을 "0건"이나 rowCount로 대체하면 안 된다.
   */
  total: number | null;
  /** 상한 출처. `'app'`은 존재하지 않는다 — 앱 절단은 S-10이 금지한다 */
  capSource: 'sql' | 'none';
  /** 합계가 상한까지의 부분합계인가 */
  totalsPartial: boolean;
}

/**
 * @param rowCount SP가 돌려준 행 수
 * @param capN     SQL 측 `TOP N`. 사본 SP가 없어 상한이 없으면 `null`
 */
export function resolveSnapshotCap(
  rowCount: number,
  capN: number | null,
): SnapshotCap {
  // 상한이 없으면 도달할 것도 없다. rowCount 가 곧 총건수다.
  if (capN === null) {
    return {
      atCap: false,
      total: rowCount,
      capSource: 'none',
      totalsPartial: false,
    };
  }

  // `>=` 다. `===` 로 쓰면 SP가 상한보다 1행 더 주는 순간(구현 차이) 판정이 빠진다.
  const atCap = rowCount >= capN;
  return {
    atCap,
    total: atCap ? null : rowCount,
    capSource: 'sql',
    totalsPartial: atCap,
  };
}
