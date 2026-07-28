import { MetaCrudExecutor } from '../../src/api/pop/meta-crud/meta-crud.executor';

/**
 * 화면 서비스 스펙에서 **진짜 `MetaCrudExecutor`** 를 주입하기 위한 프로브.
 *
 * 왜 스텁 실행기를 쓰면 안 되나: 화면 서비스 스펙들은 `{ execWriteChain: jest.fn() }` 스텁을
 * 주입한다. 그러면 엔진 안에 있는 혼합저장 가드(ARCH-01)는 **한 줄도 실행되지 않는다** —
 * "화면에서 실제로 거부되는지"를 증명하지 못한다. 그래서 여기서는 실제 엔진 인스턴스를 만들고
 * DB 경계(`MssqlService`)만 가짜로 막는다.
 *
 * DB 경계 설계: `getPool()`이 호출되면 곧바로 `DB_TOUCH_SENTINEL` 에러를 던진다.
 *   - 혼합 페이로드 → 가드가 먼저 400을 던짐 → `getPool` 호출 0회 (= DB 무접촉 증명)
 *   - 단일 태그 페이로드 → 가드 통과 → 트랜잭션 단계 진입 → 센티넬 (= 기존 동작 유지 증명)
 * 실 커넥션을 흉내 내지 않으므로 mssql 내부 구현에 의존하지 않는다.
 */
export const DB_TOUCH_SENTINEL = 'META_CRUD_PROBE_DB_TOUCHED';

export interface MetaCrudExecutorProbe {
  /** 화면 서비스 생성자에 그대로 넘길 실제 엔진 인스턴스 */
  executor: MetaCrudExecutor;
  /** 쓰기 트랜잭션용 커넥션 풀을 잡으려 한 횟수. 0 = DB를 전혀 건드리지 않았다. */
  getPoolCalls(): number;
  /** execQuery(조회)가 돌려줄 recordset을 지정 */
  setQueryRows(rows: Record<string, unknown>[]): void;
  /** execQuery가 실행한 SP 이름 목록 */
  executedQuerySps(): string[];
}

export function makeMetaCrudExecutorProbe(): MetaCrudExecutorProbe {
  let getPoolCalls = 0;
  let queryRows: Record<string, unknown>[] = [];
  const executedQuerySps: string[] = [];

  const mssql = {
    request: () => {
      const req = {
        input: () => req,
        execute: (sp: string) => {
          executedQuerySps.push(sp);
          return Promise.resolve({ recordset: queryRows });
        },
      };
      return req;
    },
    getPool: () => {
      getPoolCalls += 1;
      throw new Error(DB_TOUCH_SENTINEL);
    },
  };

  return {
    executor: new MetaCrudExecutor(mssql as never),
    getPoolCalls: () => getPoolCalls,
    setQueryRows: (rows) => {
      queryRows = rows;
    },
    executedQuerySps: () => [...executedQuerySps],
  };
}
