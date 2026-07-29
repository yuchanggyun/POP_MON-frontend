/**
 * 인스턴스 계약 가드 — 운영DB(.206)에 붙은 "계약 밖 포트" 인스턴스가 쓰기 게이트를 켠 채
 * 기동되는 것을 **DB 연결 이전에** 차단한다.
 *
 * 배경(2026-07-29 :3009 사고):
 *  - 기존 운영DB 가드는 `scripts/dev-71.mjs`(개발 기동기)에만 있었다.
 *    손으로 `PORT=3009 ts-node src/main.ts` 를 띄우면 그 가드를 전혀 거치지 않고
 *    같은 `.env`(MSSQL_HOST=운영, 쓰기 게이트 9개 true)를 그대로 상속한다.
 *  - VS Code Claude Code 세션에서는 hooks(remote-command-guard)가 그 Bash를 사전 차단했으나,
 *    Argo 세션은 settingSources:[] 라 훅이 하나도 붙지 않는다.
 *    → 훅에 의존하지 말고 **코드 게이트**로 기전을 없앤다 (AGENT-BOOTSTRAP §4-B, A7).
 *
 * 판정 규칙 (과잉차단 방지 — 통과해야 하는 쪽을 막지 않는다):
 *  - 운영 인스턴스 `PORT=3003`            → 통과 (정상 운영)
 *  - 개발DB(.71 등) 접속                   → 포트 무관 통과
 *  - 운영DB + 계약 밖 포트 + 쓰기게이트 OFF → 통과 (격리 READ-ONLY 검증 기동 :3015+)
 *  - 운영DB + 계약 밖 포트 + 쓰기게이트 ON  → **중단** (이번 사고 형태)
 */

/** 운영 POP 백엔드가 점유하는 유일한 계약 포트 (docs\PORT-CONTRACT.md) */
export const PROD_BACKEND_PORT = '3003';

/** 운영 DB 호스트 식별자 (ERP-DB-MAIN) */
export const PROD_DB_HOST_MARK = '100.206';

export interface InstanceContractViolation {
  port: string;
  host: string;
  enabledWriteGates: string[];
}

/** 켜져 있는 쓰기 게이트 키 목록을 뽑는다. 여는 값은 정확히 문자열 'true' 뿐이다. */
export function listEnabledWriteGates(
  env: Record<string, string | undefined>,
): string[] {
  return Object.keys(env)
    .filter((k) => k.endsWith('_WRITE_ENABLED'))
    .filter((k) => (env[k] ?? '').trim() === 'true')
    .sort();
}

/**
 * 계약 위반이면 위반 상세를 돌려주고, 정상이면 null.
 * (throw 하지 않는 순수 함수 — 테스트에서 양방향 실행이 가능해야 한다: G4)
 */
export function checkInstanceContract(
  env: Record<string, string | undefined>,
): InstanceContractViolation | null {
  const port = (env.PORT ?? '').trim();
  const host = (env.MSSQL_HOST ?? '').trim();

  if (!host.includes(PROD_DB_HOST_MARK)) return null; // 개발DB → 대상 아님
  if (port === PROD_BACKEND_PORT) return null; // 운영 인스턴스 → 정상

  const enabledWriteGates = listEnabledWriteGates(env);
  if (enabledWriteGates.length === 0) return null; // READ-ONLY 격리 기동 → 허용

  return { port: port || '(미지정)', host, enabledWriteGates };
}

/** 위반이면 기동을 중단시킨다. ConfigModule.forRoot({ validate }) 에서 호출한다. */
export function assertInstanceContract<T extends Record<string, unknown>>(
  env: T,
): T {
  const v = checkInstanceContract(env as Record<string, string | undefined>);
  if (v) {
    throw new Error(
      [
        `[instance-contract] 기동 중단: 운영DB(${PROD_DB_HOST_MARK})에 붙은 계약 밖 포트(PORT=${v.port}) 인스턴스가`,
        `쓰기 게이트 ${v.enabledWriteGates.length}개를 켠 채 기동하려 했습니다.`,
        `켜진 게이트: ${v.enabledWriteGates.join(', ')}`,
        `운영 인스턴스는 PORT=${PROD_BACKEND_PORT} 하나뿐입니다.`,
        `격리 검증 기동(:3015+)은 쓰기 게이트를 모두 끄고(또는 개발DB .71로) 다시 실행하십시오.`,
      ].join('\n'),
    );
  }
  return env;
}
