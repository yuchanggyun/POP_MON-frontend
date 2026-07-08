// 실DB 통합(화면2): 서비스 결과 ↔ SP 직접 실행 전컬럼 동등성 (쓰기 없음, 조회만, DataBlock2)
// 부트스트랩은 화면1 int spec(base-location.int.spec.ts) 준거:
//   MssqlService 는 PinoLogger 의존 → MssqlModule 아닌 provider 직결 + 스텁 로거 + app.init().
//   ConfigModule.forRoot(isGlobal) 로 LocationProcTypeService 의 ConfigService 도 해결.
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { LocationProcTypeRepository } from './location-proc-type.repository';
import { LocationProcTypeService } from './location-proc-type.service';

jest.setTimeout(30000);

const createStubLogger = (): PinoLogger =>
  ({
    setContext: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  }) as unknown as PinoLogger;

describe('location-proc-type (int)', () => {
  let app: INestApplication | null = null;
  let service: LocationProcTypeService;
  let mssql: MssqlService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [
        MssqlService,
        MetaCrudExecutor,
        LocationProcTypeRepository,
        LocationProcTypeService,
        { provide: PinoLogger, useValue: createStubLogger() },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();

    service = moduleRef.get(LocationProcTypeService);
    mssql = moduleRef.get(MssqlService);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('list 전체조회 = SP 직접 실행 전컬럼 일치(정렬 후, DataBlock2)', async () => {
    const viaService = await service.list('0', 0, 0);

    // 서비스 execQuery 봉투 재현: DataBlock2, 필드순 ProcSeq/ProcLocSeq/BizUnit, UserSeq=0.
    const request = mssql.request();
    request.input(
      'xmlDocument',
      sql.NVarChar(sql.MAX),
      '<ROOT><DataBlock2><ProcSeq>0</ProcSeq><ProcLocSeq>0</ProcLocSeq><BizUnit>0</BizUnit></DataBlock2></ROOT>',
    );
    request.input('xmlFlags', sql.Int, 2);
    request.input('ServiceSeq', sql.Int, 2003115);
    request.input('WorkingTag', sql.NVarChar(10), 'Q');
    request.input('CompanySeq', sql.Int, 1);
    request.input('LanguageSeq', sql.Int, 1);
    request.input('UserSeq', sql.Int, 0);
    request.input('PgmSeq', sql.Int, 2003594);
    const direct = await request.execute('evdm_SPDLocationItemQuery');
    const directSorted = [
      ...(direct.recordset as Record<string, unknown>[]),
    ].sort(
      (a, b) =>
        Number(a.ProcLocSeq) - Number(b.ProcLocSeq) ||
        Number(a.ProcSeq) - Number(b.ProcSeq) ||
        Number(a.LocSeq) - Number(b.LocSeq),
    );

    expect(viaService.length).toBe(directSorted.length);
    expect(viaService.length).toBeGreaterThan(0);
    viaService.forEach((row, i) => expect(row).toEqual(directSorted[i]));
  });

  it('lookups: 3콤보 비어있지 않음 + 생산로케이션 seq 유일(코드헬프 seq 키잉 정당성)', async () => {
    const lk = await service.lookups();
    expect(lk.procs.length).toBeGreaterThan(0);
    expect(lk.locations.length).toBeGreaterThan(0);
    expect(lk.bizUnits.length).toBeGreaterThan(0);
    // 코드헬프 셀은 name이 아닌 seq로 키잉한다. 그 정당성의 핵심 불변식은
    // "seq(ProcLocSeq)가 유일 키"라는 점이다(name은 유일성 보장 없음).
    // .206 실측: 53행/ProcLocSeq 53유일. (브리프의 '기타 name 중복' 전제는
    //  .71 사본 스냅샷 기준으로, .206에는 동일 name 중복이 존재하지 않음.)
    const seqs = lk.locations.map((l) => l.seq);
    expect(new Set(seqs).size).toBe(seqs.length); // seq 전부 유일 = 유효 키
    expect(lk.locations.every((l) => l.name != null && String(l.name).length > 0)).toBe(true);
  });
});
