// 실DB 통합 — S-08 요청별 실행 상한이 **실제 SP 실행을 끊는가**.
//
// 단위 테스트는 스텁으로 "cancel 이 호출된다"까지만 본다. 그건 우리 코드 안의 이야기다.
// 여기서는 운영 DB(.206/evdm)에서 진짜로 도는 SP를 대상으로,
// 상한을 넘겼을 때 **정해진 시간에 끊기는지**를 확인한다.
//
// 설계: 기준 조회(FU=4 31일)는 실측 8.1초짜리다(baseline 2026-07-28 18:58).
//       여기에 1.5초 상한을 걸면 반드시 상한이 먼저 걸린다.
//       "데이터가 늘어서 느려지는" 방향으로는 이 전제가 깨지지 않는다.
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import {
  executeWithTimeout,
  SpTimeoutError,
} from 'src/common/utils/sp-timeout.util';
import {
  buildEnvelope,
  MM_OUT_REQ_ITEM_PGM_SEQ,
  MM_OUT_REQ_ITEM_TIMEOUT_MS,
} from './mm-out-req-item.util';

jest.setTimeout(120000);

const SP = 'EVDM_SPDMMOutReqItemListQuery';
const SERVICE_SEQ = 2000385;

/** 실측 8.1초짜리 조회 (FU=4 / 2026-07 한 달 / 2,409행) */
const SLOW_FIELDS = {
  ReqDate: '20260601',
  ReqDateTo: '20260630',
  OutReqNo: '',
  DeptSeq: 0,
  EmpSeq: 0,
  WorkOrderNo: '',
  ProcName: '',
  WorkDate: '',
  WorkDateTo: '',
  ItemName: '',
  ItemNo: '',
  ProgStatus: 0,
  UseType: 0,
  IsReturn: '',
  FactUnit: 4,
  InWHSeq: 0,
  OutWHSeq: 0,
  ProdPlanNo: '',
  WorkCenterSeq: 0,
  WorkCenterName: '',
  ModelFrom: '',
  ModelTo: 0,
  ProductDate: '',
  ProductDateTo: '',
  DBProductDateCheck: '0',
};

const createStubLogger = (): PinoLogger =>
  ({
    setContext: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  }) as unknown as PinoLogger;

describe('S-08 실DB — 요청별 실행 상한', () => {
  let app: INestApplication;
  let mssql: MssqlService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [
        MssqlService,
        { provide: PinoLogger, useValue: createStubLogger() },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
    mssql = moduleRef.get(MssqlService);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  function slowRequest(): sql.Request {
    const request = mssql.request();
    request.input(
      'xmlDocument',
      sql.NVarChar(sql.MAX),
      buildEnvelope(SLOW_FIELDS),
    );
    request.input('xmlFlags', sql.Int, 2);
    request.input('ServiceSeq', sql.Int, SERVICE_SEQ);
    request.input('WorkingTag', sql.NVarChar(10), 'Q');
    request.input('CompanySeq', sql.Int, 1);
    request.input('LanguageSeq', sql.Int, 1);
    request.input('UserSeq', sql.Int, 0);
    request.input('PgmSeq', sql.Int, MM_OUT_REQ_ITEM_PGM_SEQ);
    return request;
  }

  it('★ 상한을 넘긴 실제 SP 실행이 상한 시점에 중단된다', async () => {
    const CAP = 1_500;
    const startedAt = Date.now();

    await expect(
      executeWithTimeout(slowRequest(), SP, CAP),
    ).rejects.toBeInstanceOf(SpTimeoutError);

    const elapsed = Date.now() - startedAt;
    // 상한 근처에서 끊겼는가 — SP 실측 8.1초를 끝까지 기다렸다면 여기서 걸린다.
    expect(elapsed).toBeLessThan(5_000);
    expect(elapsed).toBeGreaterThanOrEqual(CAP - 200);
  });

  it('상한이 충분하면 정상적으로 결과를 돌려준다 (상한이 항상 끊는 것이 아님을 확인)', async () => {
    const result = await executeWithTimeout(
      slowRequest(),
      SP,
      MM_OUT_REQ_ITEM_TIMEOUT_MS,
    );
    expect(Array.isArray(result.recordset)).toBe(true);
    expect(result.recordset.length).toBeGreaterThan(0);
  });

  it('취소된 뒤에도 커넥션 풀이 정상 동작한다 (cancel 후 재사용 가능)', async () => {
    await expect(
      executeWithTimeout(slowRequest(), SP, 1_000),
    ).rejects.toBeInstanceOf(SpTimeoutError);

    // 취소가 풀을 망가뜨리면 이 가벼운 쿼리가 실패한다
    const probe = await mssql.request().query('SELECT 1 AS ok');
    expect(probe.recordset[0].ok).toBe(1);
  });
});
