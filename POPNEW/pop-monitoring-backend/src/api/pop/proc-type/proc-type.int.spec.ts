// 실DB 통합(화면4): 서비스 결과 ↔ SP 직접 실행 전컬럼 동등성 (쓰기 없음, 조회만)
//   마스터 list = evdm_SPDPOPProcTypeQuery, 디테일 detail(ProcTypeSeq) = evdm_SPDPOPProcTypeSubQuery.
// 부트스트랩은 화면3 int spec(base-process.int.spec.ts) 준거:
//   MssqlService 는 PinoLogger 의존 → MssqlModule 아닌 provider 직결 + 스텁 로거 + app.init().
//   ConfigModule.forRoot(isGlobal) 로 ProcTypeService 의 ConfigService 도 해결.
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { ProcTypeRepository } from './proc-type.repository';
import { ProcTypeService } from './proc-type.service';

jest.setTimeout(30000);

const createStubLogger = (): PinoLogger =>
  ({
    setContext: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  }) as unknown as PinoLogger;

describe('proc-type (int)', () => {
  let app: INestApplication | null = null;
  let service: ProcTypeService;
  let mssql: MssqlService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [
        MssqlService,
        MetaCrudExecutor,
        ProcTypeRepository,
        ProcTypeService,
        { provide: PinoLogger, useValue: createStubLogger() },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();

    service = moduleRef.get(ProcTypeService);
    mssql = moduleRef.get(MssqlService);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('마스터 list = evdm_SPDPOPProcTypeQuery 전컬럼 일치', async () => {
    const via = await service.list('');

    const rq = mssql.request();
    rq.input(
      'xmlDocument',
      sql.NVarChar(sql.MAX),
      '<ROOT><DataBlock1><ProcTypeName></ProcTypeName></DataBlock1></ROOT>',
    );
    rq.input('xmlFlags', sql.Int, 2);
    rq.input('ServiceSeq', sql.Int, 2003045);
    rq.input('WorkingTag', sql.NVarChar(10), 'Q');
    rq.input('CompanySeq', sql.Int, 1);
    rq.input('LanguageSeq', sql.Int, 1);
    rq.input('UserSeq', sql.Int, 0);
    rq.input('PgmSeq', sql.Int, 2003569);
    const direct = await rq.execute('evdm_SPDPOPProcTypeQuery');
    const sorted = [...(direct.recordset as Record<string, unknown>[])].sort(
      (a, b) =>
        String(a.ProcTypeName ?? '').localeCompare(String(b.ProcTypeName ?? '')),
    );

    expect(via.length).toBe(sorted.length);
    expect(via.length).toBeGreaterThan(0);
    via.forEach((r, i) => expect(r).toEqual(sorted[i]));
  });

  it('디테일 detail = evdm_SPDPOPProcTypeSubQuery 일치 (디테일 N>0 보장)', async () => {
    // 디테일 동등성이 이 태스크의 핵심 요구. 첫 마스터 ProcTypeSeq는 디테일 0행일 수 있어
    // 0==0 공허통과가 되므로, 디테일이 실제로 존재하는 ProcTypeSeq를
    // 단일 직접쿼리로 결정적으로 선택한다(느린 마스터 순회 금지).
    const pick = await mssql
      .request()
      .query(
        'SELECT TOP 1 ProcTypeSeq FROM EVDM_TPDPOPProcTypeItem WHERE CompanySeq = 1 GROUP BY ProcTypeSeq HAVING COUNT(*) > 0 ORDER BY COUNT(*) DESC',
      );
    const picked = pick.recordset?.[0] as { ProcTypeSeq?: unknown } | undefined;
    // 디테일 행이 있는 ProcTypeSeq가 하나도 없으면 skip이 아니라 loud fail.
    expect(picked?.ProcTypeSeq).toBeDefined();
    const procTypeSeq = Number(picked!.ProcTypeSeq);
    const via = await service.detail(procTypeSeq);

    const rq = mssql.request();
    rq.input(
      'xmlDocument',
      sql.NVarChar(sql.MAX),
      `<ROOT><DataBlock1><ProcTypeSeq>${procTypeSeq}</ProcTypeSeq></DataBlock1></ROOT>`,
    );
    rq.input('xmlFlags', sql.Int, 2);
    rq.input('ServiceSeq', sql.Int, 2003045);
    rq.input('WorkingTag', sql.NVarChar(10), 'Q');
    rq.input('CompanySeq', sql.Int, 1);
    rq.input('LanguageSeq', sql.Int, 1);
    rq.input('UserSeq', sql.Int, 0);
    rq.input('PgmSeq', sql.Int, 2003569);
    const direct = await rq.execute('evdm_SPDPOPProcTypeSubQuery');
    const sorted = [...(direct.recordset as Record<string, unknown>[])].sort(
      (a, b) =>
        Number(a.ProcNo ?? 0) - Number(b.ProcNo ?? 0) ||
        String(a.ProcName ?? '').localeCompare(String(b.ProcName ?? '')),
    );

    expect(via.length).toBe(sorted.length);
    expect(via.length).toBeGreaterThan(0);
    via.forEach((r, i) => expect(r).toEqual(sorted[i]));
  });

  it('lookups: procs/workCenters/factUnits/movTypes/timeUnits 비어있지 않음', async () => {
    const lk = await service.lookups();
    expect(lk.procs.length).toBeGreaterThan(0);
    expect(lk.workCenters.length).toBeGreaterThan(0);
    expect(lk.factUnits.length).toBeGreaterThan(0);
    expect(lk.movTypes.length).toBeGreaterThan(0);
    expect(lk.timeUnits.length).toBeGreaterThan(0);
    // 스팟체크: factUnits가 Item.BizUnit 실측값(2/3/4/6/9/16)을 해석 — seq=3 존재.
    expect(lk.factUnits.some((f) => Number(f.seq) === 3)).toBe(true);
  });
});
