// 실DB 통합 — FIX2(svcw-query-fix-brief.md 근본원인#2) 검증.
//
// evdm_SSIASCustWorkOrderListQuery는 SP 자체가 90~100초대(_fnAdmEmpOrd 행별 상관서브쿼리 7개,
// 실측 편차 있음 — 2026-07-28 재검증 시 150s+ 관측). 이전엔 풀 전역 요청 타임아웃(기본 30s)에
// 걸려 mssql ETIMEOUT → 500이 발생했다(백엔드 로그 확정).
//
// 이 테스트가 증명하는 것은 "SP가 항상 120s 안에 끝난다"가 아니라(느린 SP 자체는 이 커밋의
// 스코프 밖 — report에 후속 과제로 명시) **요청별 상한이 실제로 30s→120s로 이동했는가**다.
// 실측(2026-07-28): FIX 전 30024ms에서 절단 / FIX 후 120000ms 설정 시 정확히 120017ms에서
// 절단(RequestError code=ETIMEOUT, message에 "120000ms" 포함) — 전용 풀
// (MssqlService.requestWithTimeout)이 공용 풀의 30s와 독립적으로 동작함을 확인했다.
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

describe('FIX2 실DB — repair-order-inquiry 요청별 상한이 30s→120s로 이동했는가', () => {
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

  it('★ 근본원인 재현조건(무필터→완료일자 최근 90일) — 30s 컷은 사라졌고 상한은 120s 근방', async () => {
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
    try {
      const rows = await repo.query(filter);
      const elapsedMs = Date.now() - startedAt;
      // eslint-disable-next-line no-console
      console.log(
        `[FIX2 실DB] 정상 완료 elapsedMs=${elapsedMs} rows=${rows.length}`,
      );
      expect(Array.isArray(rows)).toBe(true);
      // 30s 전역 컷이 살아있었다면 여기 도달 자체가 불가능했다(과거엔 30s에서 500).
      expect(elapsedMs).toBeGreaterThan(30_000);
    } catch (e) {
      const elapsedMs = Date.now() - startedAt;
      const err = e as { code?: string; message?: string };
      // eslint-disable-next-line no-console
      console.log(
        `[FIX2 실DB] ETIMEOUT elapsedMs=${elapsedMs} code=${String(err.code)} message=${String(err.message)}`,
      );
      // ★ 핵심 단언: 여전히 타임아웃이 나더라도 30s가 아니라 120s(전용 풀 상한) 근방에서 나야 한다.
      //   30s 근방에서 끊겼다면 전용 풀이 적용되지 않았다는 뜻(회귀).
      expect(err.code).toBe('ETIMEOUT');
      expect(elapsedMs).toBeGreaterThanOrEqual(REPAIR_ORDER_INQUIRY_TIMEOUT_MS - 3_000);
    }
  });
});
