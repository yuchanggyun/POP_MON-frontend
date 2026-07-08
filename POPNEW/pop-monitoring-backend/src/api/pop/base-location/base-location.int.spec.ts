// 실DB 통합: 서비스 결과 ↔ SP 직접 실행 전컬럼 동등성 (쓰기 없음, 조회만)
// 부트스트랩은 기존 int spec(monitoring.proc.repository.int.spec.ts) 준거:
//   MssqlService 는 PinoLogger 의존 → MssqlModule 아닌 provider 직결 + 스텁 로거 + app.init().
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { BaseLocationRepository } from './base-location.repository';
import { BaseLocationService } from './base-location.service';

jest.setTimeout(30000);

const createStubLogger = (): PinoLogger =>
  ({
    setContext: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  }) as unknown as PinoLogger;

describe('base-location (int)', () => {
  let app: INestApplication | null = null;
  let service: BaseLocationService;
  let mssql: MssqlService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [
        MssqlService,
        MetaCrudExecutor,
        BaseLocationRepository,
        BaseLocationService,
        { provide: PinoLogger, useValue: createStubLogger() },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();

    service = moduleRef.get(BaseLocationService);
    mssql = moduleRef.get(MssqlService);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('list 전체조회 = SP 직접 실행 결과와 행수·전컬럼 일치(정렬 후)', async () => {
    const viaService = await service.list('', 0);

    const request = mssql.request();
    request.input(
      'xmlDocument',
      sql.NVarChar(sql.MAX),
      '<ROOT><DataBlock1><ProcLocName></ProcLocName><BizUnit>0</BizUnit></DataBlock1></ROOT>',
    );
    request.input('xmlFlags', sql.Int, 2);
    request.input('ServiceSeq', sql.Int, 2003115);
    request.input('WorkingTag', sql.NVarChar(10), 'Q');
    request.input('CompanySeq', sql.Int, 1);
    request.input('LanguageSeq', sql.Int, 1);
    request.input('UserSeq', sql.Int, 0);
    request.input('PgmSeq', sql.Int, 2003588);
    const direct = await request.execute('evdm_SPDLocationQuery');
    const directSorted = [
      ...(direct.recordset as Record<string, unknown>[]),
    ].sort(
      (a, b) =>
        Number(a.BizUnit) - Number(b.BizUnit) ||
        Number(a.ProcLocSeq) - Number(b.ProcLocSeq),
    );

    expect(viaService.length).toBe(directSorted.length);
    expect(viaService.length).toBeGreaterThan(0);
    viaService.forEach((row, i) => expect(row).toEqual(directSorted[i]));
  });

  it('list 필터: bizUnit 지정 시 해당 행만', async () => {
    const all = await service.list('', 0);
    const firstUnit = Number(all[0].BizUnit);
    const filtered = await service.list('', firstUnit);
    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.every((r) => Number(r.BizUnit) === firstUnit)).toBe(true);
  });

  it('biz-units: 콤보 소스 비어있지 않고 조회 결과의 BizUnit을 포함', async () => {
    const units = await service.bizUnits();
    expect(units.length).toBeGreaterThan(0);
    const all = await service.list('', 0);
    const unitSet = new Set(units.map((u) => u.BizUnit));
    expect(all.every((r) => unitSet.has(Number(r.BizUnit)))).toBe(true);
  });
});
