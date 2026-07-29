// 실DB 통합 — 코드헬프 4종이 실제로 데이터를 반환하는지 확증 (조회 전용).
//
// 이 스펙의 존재 이유: 코드헬프는 파라미터 한 글자(Keyword='%')로 0행/정상이 갈린다.
// 단위 테스트는 상수만 검증하므로, 실제 SP가 응답하는지는 여기서만 알 수 있다.
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { BadRequestException } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { MmOutReqItemRepository } from './mm-out-req-item.repository';
import { MmOutReqItemProcRepository } from './mm-out-req-item.proc.repository';
import { MmOutReqItemService } from './mm-out-req-item.service';

jest.setTimeout(120000);

const createStubLogger = (): PinoLogger =>
  ({
    setContext: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  }) as unknown as PinoLogger;

describe('mm-out-req-item 코드헬프 (int)', () => {
  let app: INestApplication | null = null;
  let service: MmOutReqItemService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [
        MssqlService,
        MmOutReqItemProcRepository,
        {
          provide: MmOutReqItemRepository,
          useExisting: MmOutReqItemProcRepository,
        },
        MmOutReqItemService,
        { provide: PinoLogger, useValue: createStubLogger() },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    service = moduleRef.get(MmOutReqItemService);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('생산사업장 — 기존 파라미터(DefQueryOption=1)로 계속 동작한다', async () => {
    const rows = await service.fetchFactUnits();
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0].factUnitName).not.toBe('');
  });

  it('요청부서 — 300건 이상 반환하고 Seq/이름이 채워진다', async () => {
    const rows = await service.fetchDepts();
    expect(rows.length).toBeGreaterThan(300); // 실측 343
    expect(rows[0].deptSeq).toBeGreaterThan(0);
    expect(rows.some((r) => (r.deptName ?? '').length > 0)).toBe(true);
  });

  it('창고 — 300건 이상 반환한다 (입고/출고 공용)', async () => {
    const rows = await service.fetchWarehouses();
    expect(rows.length).toBeGreaterThan(300); // 실측 396
    expect(rows[0].whSeq).toBeGreaterThan(0);
  });

  it('요청자 — 키워드로 좁혀 반환한다', async () => {
    const rows = await service.fetchEmps('김');
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThan(2936); // 전량(실측 2,936)보다 적어야 좁혀진 것
    expect(rows.every((r) => r.empSeq > 0)).toBe(true);
  });

  it('★ 요청자 키워드 없이는 400 — 2,936건 전량 전송 방지', async () => {
    await expect(service.fetchEmps('')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.fetchEmps(undefined)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.fetchEmps('   ')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  /**
   * 코드헬프로 고른 Seq가 **실제 조회조건으로 동작하는지** 확인한다.
   * 콤보만 채워지고 필터가 안 걸리면 사용자는 걸렀다고 오해한다(기종 사례와 동일한 함정).
   */
  describe('★ 코드헬프 조건이 실제로 결과를 좁히는가', () => {
    const BASE = { reqDate: '20260701', reqDateTo: '20260731', factUnit: 4 };

    // ※ pageSize 인자는 S-10 전환으로 폐지됐다(주면 400). 스냅샷 1회가 전체다.
    it('요청부서(deptSeq)를 주면 결과가 줄어든다', async () => {
      const all = await service.fetchRows({ ...BASE });
      expect(all.rowCount).toBeGreaterThan(0);
      // 실제 결과에 등장한 부서 하나로 좁힌다
      const someDept = all.rows.find((r) => (r.deptSeq ?? 0) > 0)?.deptSeq ?? 0;
      expect(someDept).toBeGreaterThan(0);
      const narrowed = await service.fetchRows({
        ...BASE,
        deptSeq: someDept,
      });
      expect(narrowed.rowCount).toBeGreaterThan(0);
      expect(narrowed.rowCount).toBeLessThanOrEqual(all.rowCount);
      expect(narrowed.rows.every((r) => r.deptSeq === someDept)).toBe(true);
    });

    it('출고창고(outWHSeq)를 주면 결과가 줄어든다', async () => {
      const all = await service.fetchRows({ ...BASE });
      const someWH = all.rows.find((r) => (r.outWHSeq ?? 0) > 0)?.outWHSeq ?? 0;
      expect(someWH).toBeGreaterThan(0);
      const narrowed = await service.fetchRows({
        ...BASE,
        outWHSeq: someWH,
      });
      expect(narrowed.rowCount).toBeGreaterThan(0);
      expect(narrowed.rows.every((r) => r.outWHSeq === someWH)).toBe(true);
    });

    it('존재하지 않는 부서 Seq는 0건이 된다 (조건이 살아있다는 반증)', async () => {
      const none = await service.fetchRows({
        ...BASE,
        deptSeq: 99999999,
      });
      expect(none.rowCount).toBe(0);
    });
  });
});
