// 실DB 통합 — 포트-SELECT 최적화(svcw-repair-order-optimize) 검증.
//
// 배경: 원 SP evdm_SSIASCustWorkOrderListQuery는 >120s로 타임아웃했다. 근본원인은 배송 파생테이블(DD)이
// 외부 행마다 재계산되던 것(nested-loop recompute). repository를 #DD·#EmpOrd 1회 실체화 포트-SELECT로
// 재작성해 광범위 조회도 <3초(db206 실측 2.4s/36,058행, 111.97s→2.86s ≈ 39x)로 끝난다.
//
// 이 테스트가 증명하는 것: 근본원인 재현조건(무필터→완료일자 최근 90일)이 이제 **30s 상한 안에서
// 정상 완료**한다(과거엔 30s 전역 컷에서 500, 그 후에도 SP 자체가 90~120s였다). 전용 풀
// (MssqlService.requestWithTimeout)은 회귀 방어선으로 유지한다.
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import {
  REPAIR_ORDER_INQUIRY_TIMEOUT_MS,
  RepairOrderInquiryFilter,
  SvcRepairOrderInquiryRepository,
} from './repair-order-inquiry.repository';
import { recentDays90 } from '../_shared/date-guard';

jest.setTimeout(150_000);

const createStubLogger = (): PinoLogger =>
  ({
    setContext: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  }) as unknown as PinoLogger;

describe('포트-SELECT 최적화 실DB — repair-order-inquiry 광범위 조회가 30s 안에 정상 완료되는가', () => {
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

  it('★ 근본원인 재현조건(무필터→완료일자 최근 90일) — 30s 안에 정상 완료(행 배열 반환)', async () => {
    const repo = new SvcRepairOrderInquiryRepository(mssql);
    const { fr, to } = recentDays90();
    const filter: RepairOrderInquiryFilter = {
      frDate: fr,
      toDate: to,
      custSeq: 0,
      itemNo: '',
      recvNo: '',
      bizUnit: 0,
      workOrderDateFr: '',
      workOrderDateTo: '',
      chargeType: 0,
      itemSeq: 0,
      costType: 0,
      lotNo: '',
      userSeq: 0,
    };

    const startedAt = Date.now();
    const rows = await repo.query(filter);
    const elapsedMs = Date.now() - startedAt;
    // eslint-disable-next-line no-console
    console.log(
      `[포트최적화 실DB] 정상 완료 elapsedMs=${elapsedMs} rows=${rows.length} (전용 풀 상한=${REPAIR_ORDER_INQUIRY_TIMEOUT_MS}ms)`,
    );
    expect(Array.isArray(rows)).toBe(true);
    // 최적화 후: 광범위 조회가 30s 전역 상한보다 훨씬 빨리 끝나야 한다(과거엔 여기서 30s컷 500 또는 90~120s).
    expect(elapsedMs).toBeLessThan(30_000);
  });

  it('★ 광범위(무필터 전체기간) 조회도 전용 풀 상한 안에서 완료된다', async () => {
    const repo = new SvcRepairOrderInquiryRepository(mssql);
    const filter: RepairOrderInquiryFilter = {
      frDate: '',
      toDate: '',
      custSeq: 0,
      itemNo: '',
      recvNo: '',
      bizUnit: 0,
      workOrderDateFr: '',
      workOrderDateTo: '',
      chargeType: 0,
      itemSeq: 0,
      costType: 0,
      lotNo: '',
      userSeq: 0,
    };

    const startedAt = Date.now();
    const rows = await repo.query(filter);
    const elapsedMs = Date.now() - startedAt;
    // eslint-disable-next-line no-console
    console.log(
      `[포트최적화 실DB] 전체기간 완료 elapsedMs=${elapsedMs} rows=${rows.length}`,
    );
    expect(Array.isArray(rows)).toBe(true);
    expect(elapsedMs).toBeLessThan(REPAIR_ORDER_INQUIRY_TIMEOUT_MS);
  });
});
