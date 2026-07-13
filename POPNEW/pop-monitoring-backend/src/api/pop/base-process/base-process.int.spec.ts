// 실DB 통합(화면3): 서비스 결과 ↔ SP 직접 실행 전컬럼 동등성 (쓰기 없음, 조회만)
//   마스터 list = evdm_SPDPOPBaseProcessQuery, 디테일 detail(ProcSeq) = evdm_SPDProcLocationQuery.
// 부트스트랩은 화면2 int spec(location-proc-type.int.spec.ts) 준거:
//   MssqlService 는 PinoLogger 의존 → MssqlModule 아닌 provider 직결 + 스텁 로거 + app.init().
//   ConfigModule.forRoot(isGlobal) 로 BaseProcessService 의 ConfigService 도 해결.
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { BaseProcessRepository } from './base-process.repository';
import { BaseProcessService } from './base-process.service';

jest.setTimeout(30000);

const createStubLogger = (): PinoLogger =>
  ({
    setContext: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  }) as unknown as PinoLogger;

describe('base-process (int)', () => {
  let app: INestApplication | null = null;
  let service: BaseProcessService;
  let mssql: MssqlService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [
        MssqlService,
        MetaCrudExecutor,
        BaseProcessRepository,
        BaseProcessService,
        { provide: PinoLogger, useValue: createStubLogger() },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();

    service = moduleRef.get(BaseProcessService);
    mssql = moduleRef.get(MssqlService);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('마스터 list = evdm_SPDPOPBaseProcessQuery 전컬럼 일치', async () => {
    const via = await service.list('');

    const rq = mssql.request();
    rq.input(
      'xmlDocument',
      sql.NVarChar(sql.MAX),
      '<ROOT><DataBlock1><ProcName></ProcName></DataBlock1></ROOT>',
    );
    rq.input('xmlFlags', sql.Int, 2);
    rq.input('ServiceSeq', sql.Int, 2003115);
    rq.input('WorkingTag', sql.NVarChar(10), 'Q');
    rq.input('CompanySeq', sql.Int, 1);
    rq.input('LanguageSeq', sql.Int, 1);
    rq.input('UserSeq', sql.Int, 0);
    rq.input('PgmSeq', sql.Int, 2003570);
    const direct = await rq.execute('evdm_SPDPOPBaseProcessQuery');
    const sorted = [...(direct.recordset as Record<string, unknown>[])].sort(
      (a, b) =>
        String(a.ProcName).localeCompare(String(b.ProcName)) ||
        Number(a.ProcSeq) - Number(b.ProcSeq),
    );

    expect(via.length).toBe(sorted.length);
    expect(via.length).toBeGreaterThan(0);
    via.forEach((r, i) => expect(r).toEqual(sorted[i]));
  });

  it('디테일 detail(첫 마스터 ProcSeq) = evdm_SPDProcLocationQuery 일치', async () => {
    const master = await service.list('');
    const procSeq = Number(master[0].ProcSeq);
    const via = await service.detail(procSeq);

    const rq = mssql.request();
    rq.input(
      'xmlDocument',
      sql.NVarChar(sql.MAX),
      `<ROOT><DataBlock1><ProcSeq>${procSeq}</ProcSeq></DataBlock1></ROOT>`,
    );
    rq.input('xmlFlags', sql.Int, 2);
    rq.input('ServiceSeq', sql.Int, 2003115);
    rq.input('WorkingTag', sql.NVarChar(10), 'Q');
    rq.input('CompanySeq', sql.Int, 1);
    rq.input('LanguageSeq', sql.Int, 1);
    rq.input('UserSeq', sql.Int, 0);
    rq.input('PgmSeq', sql.Int, 2003570);
    const direct = await rq.execute('evdm_SPDProcLocationQuery');
    const sorted = [...(direct.recordset as Record<string, unknown>[])].sort(
      (a, b) =>
        String(a.ProcLocName ?? '').localeCompare(String(b.ProcLocName ?? '')),
    );

    expect(via.length).toBe(sorted.length);
    via.forEach((r, i) => expect(r).toEqual(sorted[i]));
  });

  it('lookups: locations/procTypes 비어있지 않음', async () => {
    const lk = await service.lookups();
    expect(lk.locations.length).toBeGreaterThan(0);
    expect(lk.procTypes.length).toBeGreaterThan(0);
  });
});
