import * as sql from 'mssql';
import { MssqlService } from 'src/infra/mssql/mssql.service';

/**
 * 쓰기 트랜잭션 러너 옵션.
 * - rollbackOnly: true면 fn 성공 시에도 commit 대신 rollback (무커밋 검증용)
 * - _mkTx: 테스트 주입용 트랜잭션 팩토리 (기본은 new sql.Transaction(pool))
 */
export interface RunOpts {
  rollbackOnly?: boolean;
  _mkTx?: (pool: sql.ConnectionPool) => sql.Transaction;
}

/**
 * begin → fn(tx) → (rollbackOnly ? rollback : commit) 을 보장하는 트랜잭션 러너.
 * fn 예외 시 rollback 후 재throw. rollback 자체가 실패해도(이미 종료 등) 무시하고 원 예외를 전파.
 */
export async function runInTx<T>(
  mssql: MssqlService,
  fn: (tx: sql.Transaction) => Promise<T>,
  opts: RunOpts = {},
): Promise<T> {
  const pool = mssql.getPool();
  const tx = opts._mkTx ? opts._mkTx(pool) : new sql.Transaction(pool);
  await tx.begin();
  try {
    const result = await fn(tx);
    if (opts.rollbackOnly) {
      await tx.rollback();
    } else {
      await tx.commit();
    }
    return result;
  } catch (e) {
    try {
      await tx.rollback();
    } catch {
      /* 이미 종료된 트랜잭션 등 — 원 예외를 우선 전파 */
    }
    throw e;
  }
}

/** 트랜잭션 컨텍스트에서 SP를 EXEC. */
export async function execSp(
  tx: sql.Transaction,
  spName: string,
  inputs: { name: string; type: sql.ISqlType; value: unknown }[],
): Promise<sql.IProcedureResult<unknown>> {
  const req = new sql.Request(tx);
  for (const i of inputs) req.input(i.name, i.type, i.value);
  return req.execute(spName);
}
