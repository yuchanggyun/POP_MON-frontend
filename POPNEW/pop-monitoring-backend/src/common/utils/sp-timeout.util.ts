// src/common/utils/sp-timeout.util.ts
//
// ★ S-08 — 조회 비용 방어선은 **분포 비의존 축을 반드시 하나 포함한다.**
//
// [왜 필요한가]
//   조회조건 검증(기간 상한·행 예산)은 "입력이 얼마나 넓은가"를 본다. 그런데 실제 비용은
//   **데이터 분포**가 정한다. 자재출고 2002757 실측(.206/evdm, 2026-07-28 18:58):
//       FU=4 31일 → 2,409행 /  8.1초
//       FU=2 15일 → 5,741행 / 17.6초
//       FU=3  4일 → 9,027행 / 29.7초   ← 게이트 상한을 **정확히 지킨** 조회
//   즉 상한을 지켜도 30초에 닿는다. 입력 기준 게이트만으로는 상한이 생기지 않는다.
//
// [전역 풀 타임아웃은 대체재가 아니다]
//   `MssqlService`의 풀 `requestTimeout`(.env MSSQL_REQUEST_TIMEOUT)은 전 화면 공통값이라
//   화면별 특성을 반영하지 못하고, 무엇보다 **화면마다 다른 사유 메시지를 줄 수 없다**.
//   S-08은 요청별 방어선을 별도로 요구한다.
//
// [핵심 — 반드시 서버측 실행까지 끊는다]
//   Promise만 버리고 응답을 끊으면 DB는 계속 돌면서 커넥션과 CPU를 문다. 그건 방어가 아니다.
//   `request.cancel()`로 서버측 실행을 중단시킨다. (참조 구현: frontend/lib/ksXml.mjs:187)
import * as sql from 'mssql';

/** 요청별 실행 상한 초과. 전역 필터가 5xx로 마스킹하지 않도록 호출부가 4xx로 변환한다. */
export class SpTimeoutError extends Error {
  readonly code = 'SP_TIMEOUT';

  constructor(
    readonly spName: string,
    readonly timeoutMs: number,
  ) {
    super(`SP 실행이 ${timeoutMs}ms를 초과해 중단했습니다: ${spName}`);
    this.name = 'SpTimeoutError';
  }
}

export function isSpTimeoutError(e: unknown): e is SpTimeoutError {
  return e instanceof SpTimeoutError;
}

export interface ExecuteWithTimeoutOptions {
  /**
   * `'sp'`(기본) — `request.execute(spName)`
   * `'query'`    — `request.query(sql)` : 사전 COUNT 같은 인라인 SQL 용.
   *                이 경우 `spName` 자리에 SQL 본문을 넘긴다.
   */
  mode?: 'sp' | 'query';
  /** 오류 메시지에 쓸 이름. `query` 모드에서 SQL 본문이 그대로 노출되는 것을 막는다 */
  label?: string;
}

/**
 * 요청별 실행 상한을 걸어 SP를 실행한다.
 *
 * @param request   `MssqlService.request()`로 만든 요청 (input 바인딩 완료 상태)
 * @param spName    실행할 SP명 (화이트리스트 검증은 호출부 책임)
 * @param timeoutMs 상한(ms). **0 이하를 주면 상한이 사라지므로 던진다** —
 *                  "가드를 0으로 되돌리는" 변이가 조용히 통과하면 안 된다(G1-10 ②).
 */
export async function executeWithTimeout<T = unknown>(
  request: sql.Request,
  spName: string,
  timeoutMs: number,
  opts: ExecuteWithTimeoutOptions = {},
): Promise<sql.IProcedureResult<T>> {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new Error(
      `요청별 타임아웃(S-08)은 양수여야 합니다: ${spName} timeoutMs=${String(timeoutMs)}`,
    );
  }

  let timer: NodeJS.Timeout | undefined;
  try {
    // `mode: 'query'` 는 사전 COUNT 처럼 **SP가 아닌 인라인 SQL** 을 같은 방어선 아래에서
    // 돌릴 때 쓴다. 이때 `spName` 인자에는 SQL 본문이 들어온다.
    // 타임아웃·cancel 동작은 완전히 동일하다 — 방어선을 갈래별로 다르게 만들지 않는다.
    const running =
      opts.mode === 'query'
        ? (request.query<T>(spName) as Promise<sql.IProcedureResult<T>>)
        : request.execute<T>(spName);

    return await Promise.race([
      running,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          try {
            request.cancel();
          } catch {
            /* 이미 끝난 요청이면 무시 */
          }
          reject(new SpTimeoutError(opts.label ?? spName, timeoutMs));
        }, timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
