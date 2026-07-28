import {
  Injectable,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as sql from 'mssql';
import {
  getRequiredBoolean,
  getRequiredNumber,
} from 'src/common/utils/config.util';
import { PinoLogger } from 'nestjs-pino';

@Injectable()
export class MssqlService implements OnModuleInit, OnApplicationShutdown {
  constructor(
    private readonly config: ConfigService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(MssqlService.name);
  }
  private pool: sql.ConnectionPool | null = null;
  /**
   * ★ FIX2(svcw-query-fix, 2026-07-28) — 특정 SP(evdm_SSIASCustWorkOrderListQuery, 90~100s)만
   * 요청 타임아웃을 늘려야 하는 상황. tedious는 요청별 timeout을 지원한다
   * (node_modules/tedious/lib/connection.js:1290 `request.timeout !== undefined ? request.timeout
   * : this.config.options.requestTimeout`)만 **mssql 패키지가 이를 외부로 노출하지 않는다**
   * (node_modules/mssql/lib/tedious/request.js·base/request.js 실측 — `.timeout` 패스스루 0건).
   * 실DB 재현(2026-07-28)으로 확인: 이 제약 때문에 애플리케이션 레이어의 Promise.race 기반
   * 상한(S-08 sp-timeout.util)은 풀의 requestTimeout(기본 30s)**보다 짧게만** 유효하고, 그보다
   * **길게는 절대 늘릴 수 없다** — tedious 내부 타이머가 먼저 ETIMEOUT을 던진다(30024ms에서 절단
   * 실측). 전역 MSSQL_REQUEST_TIMEOUT을 올리면 전 화면에 영향이 가므로, requestTimeout이 다른
   * 전용 풀을 이 SP에만 lazy 생성해 격리한다. 공용 pool은 전혀 건드리지 않는다.
   */
  private readonly timeoutPools = new Map<number, Promise<sql.ConnectionPool>>();

  async onModuleInit(): Promise<void> {
    this.pool = await this.createPool();
    this.logger.info(
      { event: 'infra.mssql.pool', operation: 'initialized' },
      'MSSQL pool initialized',
    );
  }

  getPool(): sql.ConnectionPool {
    if (!this.pool) {
      throw new Error('MSSQL connection pool is not initialized');
    }

    return this.pool;
  }

  request(): sql.Request {
    return this.getPool().request();
  }

  /**
   * requestTimeoutMs로 격리된 전용 풀에서 Request를 얻는다(FIX2). 풀 크기는 작게(max 2) 두어
   * 공용 풀과 자원을 분리하고, 동일 timeoutMs 재호출 시 lazy 생성된 풀을 재사용한다.
   */
  async requestWithTimeout(requestTimeoutMs: number): Promise<sql.Request> {
    let poolPromise = this.timeoutPools.get(requestTimeoutMs);
    if (!poolPromise) {
      poolPromise = this.createPool({
        requestTimeout: requestTimeoutMs,
        poolMax: 2,
        poolMin: 0,
      });
      this.timeoutPools.set(requestTimeoutMs, poolPromise);
    }
    const pool = await poolPromise;
    return pool.request();
  }

  async onApplicationShutdown(signal?: string): Promise<void> {
    this.logger.info(
      {
        event: 'infra.mssql.pool',
        operation: 'shutdown',
        signal: signal ?? null,
      },
      'closing MSSQL pool',
    );

    if (this.pool) {
      await this.pool.close();
      this.pool = null;
    }

    for (const poolPromise of this.timeoutPools.values()) {
      const pool = await poolPromise.catch(() => null);
      if (pool) await pool.close();
    }
    this.timeoutPools.clear();
  }

  private async createPool(
    overrides: {
      requestTimeout?: number;
      poolMax?: number;
      poolMin?: number;
    } = {},
  ): Promise<sql.ConnectionPool> {
    const pool = new sql.ConnectionPool({
      server: this.config.getOrThrow<string>('MSSQL_HOST'),
      port: getRequiredNumber(this.config, 'MSSQL_PORT'),
      user: this.config.getOrThrow<string>('MSSQL_USER'),
      password: this.config.getOrThrow<string>('MSSQL_PASSWORD'),
      database: this.config.getOrThrow<string>('MSSQL_DB'),
      options: {
        encrypt: getRequiredBoolean(this.config, 'MSSQL_ENCRYPT'),
        trustServerCertificate: getRequiredBoolean(
          this.config,
          'MSSQL_TRUST_CERT',
        ),
        enableArithAbort: true,
      },
      pool: {
        max: overrides.poolMax ?? getRequiredNumber(this.config, 'MSSQL_POOL_MAX'),
        min: overrides.poolMin ?? getRequiredNumber(this.config, 'MSSQL_POOL_MIN'),
        idleTimeoutMillis: getRequiredNumber(
          this.config,
          'MSSQL_POOL_IDLE_TIMEOUT',
        ),
      },
      requestTimeout:
        overrides.requestTimeout ??
        getRequiredNumber(this.config, 'MSSQL_REQUEST_TIMEOUT'),
    });

    return pool.connect();
  }
}
