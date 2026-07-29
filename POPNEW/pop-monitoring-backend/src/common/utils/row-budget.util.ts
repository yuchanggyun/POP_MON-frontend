// src/common/utils/row-budget.util.ts
//
// ★ 사전 COUNT 게이트의 판정부 — 화면 공통.
//
// [왜 공통으로 두는가]
//   판정 **규칙**이 두 벌이 되면 한쪽만 고쳐진다. 규칙은 한 곳에만 둔다.
//
// [그런데 R04에서 한 번 틀렸다 — 경계선의 위치]
//   처음엔 회귀식(`0.73 + 0.00289×행수`)을 이 파일에 **하드코딩**했다.
//   그 식은 2002757 표본에서 나온 것인데 2003412가 그대로 가져다 쓰면서,
//   실제 11.4초에 끝나는 조회에 대고 **"약 202초 걸린다"는 거짓 수치**를 사용자에게 보여줬다.
//   (QA R04 Q2 / 3412 실측 T ≈ 4.9초 + 0.000094×행수 — 2757의 1/35 기울기)
//
//   공유가 틀린 게 아니라 **비용모델까지 공유한 것**이 틀렸다.
//   그래서 지금은 규칙만 공유하고, 비용모델은 화면이 주입한다(`SpCostModel`).
//
// [측정 범위를 코드가 안다]
//   R02·R04에서 두 번 무너진 원인은 전부 "측정한 구간 밖으로 결론을 옮긴 것"이었다.
//   `measuredRowRange`를 필수 필드로 두어, **범위 밖에서는 초를 말하지 않는다.**

/**
 * 화면별 비용모델. **그 화면에서 직접 측정한 값만** 넣는다.
 * 다른 화면 계수를 가져다 쓰는 순간 사용자에게 거짓 수치가 나간다.
 */
export interface SpCostModel {
  /** 화면 식별 (로그·오류 추적용) */
  readonly screen: string;
  /**
   * 예상 실행시간(ms).
   * @param rows      사전 COUNT 로 센 적재 예정 행수 (L)
   * @param scanWidth 필터 전 스캔폭 (W). 화면이 재지 않으면 undefined
   */
  estimateMs(rows: number, scanWidth?: number): number;
  /** 행 예산 */
  readonly budget: number;
  /**
   * 시간 예산(ms). `estimateMs` 가 이 값을 넘으면 행 예산과 무관하게 막는다.
   *
   * ★ 이 축이 없으면 `scanWidth` 를 재고도 쓰지 않는 셈이 된다.
   *   작업일 축은 **적재 0행인데 11.6초**가 걸린다 — 행 예산만으로는 원리적으로 못 잡는다.
   *   (QA R04 Q3: 1변수 모델이 이 구간에서 15.9배 과소예측)
   */
  readonly timeBudgetMs: number;
  /** 이 모델이 **실측으로 검증된** L 범위. 범위 밖은 추정임을 코드가 안다 */
  readonly measuredRowRange: readonly [number, number];
  /** 근거 (실측 일자·표본수) */
  readonly evidence: string;
}

export interface RowBudgetVerdict {
  /** 사전 COUNT 로 센 적재 예정 행수 (추정이 아니라 실측) */
  estimatedRows: number;
  /** 필터 전 스캔폭 (재지 않았으면 undefined) */
  scanWidth?: number;
  /** 허용 예산 */
  budget: number;
  /** 예산 초과 — SP 를 실행하면 안 된다 */
  overBudget: boolean;
  /** 막힌 이유. 진단·로그에서 두 축을 구분하기 위해 남긴다 */
  reason?: 'rows' | 'time';
  /** 예상 실행시간(ms) — 화면 모델 기반 추정 */
  estimatedMs: number;
  /** 이 행수가 모델의 **실측 검증 범위** 안인가 */
  inMeasuredRange: boolean;
  /** 사용자 노출 메시지 (overBudget 일 때만) */
  message?: string;
}

/**
 * 사전 COUNT 결과로 조회 가능 여부를 판정한다.
 *
 * 막을 때는 **왜 막혔고 무엇을 하면 되는지**를 같이 준다.
 * 단, 모델이 검증되지 않은 구간에서는 **초를 말하지 않는다** —
 * 검증 범위 밖의 외삽이 곧 "202초" 거짓말의 정체였다.
 *
 * @param narrowHint 화면별로 좁힐 수 있는 조건 이름 (화면마다 조회조건이 다르다)
 */
export function judgeRowBudget(
  estimatedRows: number,
  model: SpCostModel,
  narrowHint: string,
  scanWidth?: number,
): RowBudgetVerdict {
  // ★ 판정부 자체의 fail-open 차단 (QA R04 Q6).
  //   리포지토리에도 같은 방어가 있지만 그건 구현마다 복붙된 것이고,
  //   추상 계약에는 없다. 방어는 **계약을 소유한 곳**에 둔다.
  //   NaN 은 `NaN > budget` 이 false 라 조용히 통과한다 — 가장 위험한 형태의 통과다.
  if (!Number.isFinite(estimatedRows) || estimatedRows < 0) {
    throw new Error(
      `사전 COUNT 결과가 유효하지 않습니다: ${String(estimatedRows)} (${model.screen})`,
    );
  }
  if (
    scanWidth !== undefined &&
    (!Number.isFinite(scanWidth) || scanWidth < 0)
  ) {
    throw new Error(
      `스캔폭 측정값이 유효하지 않습니다: ${String(scanWidth)} (${model.screen})`,
    );
  }

  const estimatedMs = model.estimateMs(estimatedRows, scanWidth);
  const [lo, hi] = model.measuredRowRange;
  const inMeasuredRange = estimatedRows >= lo && estimatedRows <= hi;
  // 두 축 중 **하나라도** 넘으면 막는다.
  //  · 행 축   — 모집단이 검증 구간을 벗어났는가
  //  · 시간 축 — 스캔폭까지 반영한 예상 시간이 실행상한을 넘는가
  const overRows = estimatedRows > model.budget;
  const overTime = estimatedMs > model.timeBudgetMs;
  const overBudget = overRows || overTime;

  const base: RowBudgetVerdict = {
    estimatedRows,
    scanWidth,
    budget: model.budget,
    overBudget,
    estimatedMs,
    inMeasuredRange,
  };
  if (!overBudget) return base;

  const reason: 'rows' | 'time' = overRows ? 'rows' : 'time';
  const rows = estimatedRows.toLocaleString('ko-KR');
  const shrink = Math.max(2, Math.ceil(estimatedRows / model.budget));

  // 시간 축으로 막힌 경우는 행수가 적을 수 있다("2,422건인데 왜 막히나").
  // 그때 "몇 분의 1로 줄이라"는 안내는 맞지 않으므로 문구를 나눈다.
  if (reason === 'time') {
    return {
      ...base,
      reason,
      message:
        `조회 범위가 너무 넓습니다. 이 조건은 약 ${Math.round(estimatedMs / 1000)}초가 걸려 ` +
        `완료되기 전에 중단됩니다. 조회건수(약 ${rows}건)보다 훑어야 하는 범위가 넓기 때문입니다. ` +
        `기간을 줄이고 ${narrowHint}을 함께 지정해 다시 조회하세요.`,
    };
  }

  const message = inMeasuredRange
    ? // 검증된 구간 — 초를 말해도 된다
      `조회 범위가 너무 넓습니다. 이 조건은 약 ${rows}건을 읽어야 해서 ` +
      `약 ${Math.round(estimatedMs / 1000)}초가 걸리고, 완료되기 전에 중단됩니다. ` +
      `기간을 지금의 약 ${shrink}분의 1로 줄이거나 ${narrowHint}을 추가해 다시 조회하세요.`
    : // 검증 범위 밖 — **초를 말하지 않는다**
      `조회 범위가 너무 넓습니다. 이 조건은 약 ${rows}건으로, ` +
      `지금까지 검증된 범위(최대 ${hi.toLocaleString('ko-KR')}건)를 넘습니다. ` +
      `기간을 지금의 약 ${shrink}분의 1로 줄이거나 ${narrowHint}을 추가해 다시 조회하세요.`;

  return { ...base, reason, message };
}
