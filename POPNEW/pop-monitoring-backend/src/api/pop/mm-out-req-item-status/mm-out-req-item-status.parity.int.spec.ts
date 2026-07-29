// 실DB 통합 parity 게이트 — 웹 서비스 결과 ↔ 원화면 SP 직접 실행 동등성 (조회 전용).
// 기준 조건: ReqDate=20260701~20260731, FactUnit=4 (probe 실측 893행 / 5.94초)
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { BadRequestException } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { MmOutReqItemStatusRepository } from './mm-out-req-item-status.repository';
import { MmOutReqItemStatusProcRepository } from './mm-out-req-item-status.proc.repository';
import { MmOutReqItemStatusService } from './mm-out-req-item-status.service';
import {
  mapMmOutReqItemStatusRow,
  mmOutReqItemStatusRowKey,
  MM_OUT_REQ_ITEM_STATUS_PGM_SEQ,
  RawMmOutReqItemStatusRow,
  sumMmOutReqItemStatusRows,
} from './mm-out-req-item-status.util';
import type { MmOutReqItemStatusQueryDto } from './dto/request';

jest.setTimeout(120000);

const BASE_QUERY = {
  reqDate: '20260701',
  reqDateTo: '20260731',
  factUnit: 4,
};

const createStubLogger = (): PinoLogger =>
  ({
    setContext: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  }) as unknown as PinoLogger;

async function execSpDirect(
  mssql: MssqlService,
): Promise<RawMmOutReqItemStatusRow[]> {
  const request = mssql.request();
  request.input(
    'xmlDocument',
    sql.NVarChar(sql.MAX),
    `<ROOT><DataBlock1><ReqDate>${BASE_QUERY.reqDate}</ReqDate>` +
      `<ReqDateTo>${BASE_QUERY.reqDateTo}</ReqDateTo>` +
      `<WorkOrderNo></WorkOrderNo>` +
      `<FactUnit>${BASE_QUERY.factUnit}</FactUnit></DataBlock1></ROOT>`,
  );
  request.input('xmlFlags', sql.Int, 2);
  request.input('ServiceSeq', sql.Int, 2002910);
  request.input('WorkingTag', sql.NVarChar(10), 'Q');
  request.input('CompanySeq', sql.Int, 1);
  request.input('LanguageSeq', sql.Int, 1);
  request.input('UserSeq', sql.Int, 0);
  request.input('PgmSeq', sql.Int, MM_OUT_REQ_ITEM_STATUS_PGM_SEQ);
  const result = await request.execute(
    'EVDM_SPDMMOutReqItemListQuery_NewTestWorkOrd',
  );
  return (result.recordset ?? []) as RawMmOutReqItemStatusRow[];
}

describe('mm-out-req-item-status parity (int)', () => {
  let app: INestApplication | null = null;
  let service: MmOutReqItemStatusService;
  let mssql: MssqlService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [
        MssqlService,
        MmOutReqItemStatusProcRepository,
        {
          provide: MmOutReqItemStatusRepository,
          useExisting: MmOutReqItemStatusProcRepository,
        },
        MmOutReqItemStatusService,
        { provide: PinoLogger, useValue: createStubLogger() },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();

    service = moduleRef.get(MmOutReqItemStatusService);
    mssql = moduleRef.get(MssqlService);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('행수·합계가 SP 직접 실행과 일치한다', async () => {
    const viaService = await service.fetchRows({ ...BASE_QUERY });
    const direct = await execSpDirect(mssql);

    expect(viaService.rowCount).toBe(direct.length);
    expect(viaService.total).toBe(direct.length);
    expect(viaService.atCap).toBe(false);
    expect(viaService.totalsPartial).toBe(false);

    const directTotals = sumMmOutReqItemStatusRows(
      direct.map(mapMmOutReqItemStatusRow),
    );
    expect(viaService.totals.orderQty).toBeCloseTo(directTotals.orderQty, 4);
    expect(viaService.totals.qty).toBeCloseTo(directTotals.qty, 4);
    expect(viaService.totals.progQty).toBeCloseTo(directTotals.progQty, 4);
    expect(viaService.totals.leftQty).toBeCloseTo(directTotals.leftQty, 4);
    expect(viaService.totals.inQty).toBeCloseTo(directTotals.inQty, 4);
    expect(viaService.totals.notInQty).toBeCloseTo(directTotals.notInQty, 4);
  });

  it('결과셋 컬럼 계약이 유지된다 (SP 15컬럼 → 웹 매핑 누락 없음)', async () => {
    const direct = await execSpDirect(mssql);
    if (direct.length === 0) {
      throw new Error(
        'parity 기준 데이터가 0건이다 — 기준 조건을 재설정해야 한다',
      );
    }
    expect(Object.keys(direct[0])).toHaveLength(15);
    expect(Object.keys(mapMmOutReqItemStatusRow(direct[0]))).toHaveLength(15);
  });

  /* ★ G1-1 — 페이징 순회 무결성 (운영 실데이터) */
  it('★ G1-1 전 페이지 순회 = 전체 집합 (중복 0 / 누락 0)', async () => {
    const snap = await service.fetchRows({ ...BASE_QUERY });
    if (snap.rowCount < 2) {
      throw new Error(
        `G1-1 기준 데이터가 ${snap.rowCount}건이다 — 순회 검증이 성립하지 않는다`,
      );
    }
    const PAGE = 50;
    const seen: string[] = [];
    for (let p = 0; p * PAGE < snap.rows.length; p++) {
      seen.push(
        ...snap.rows
          .slice(p * PAGE, (p + 1) * PAGE)
          .map(mmOutReqItemStatusRowKey),
      );
    }
    const all = snap.rows.map(mmOutReqItemStatusRowKey);
    expect(seen).toHaveLength(all.length); // 누락 0
    expect(new Set(seen).size).toBe(new Set(all).size); // 중복 0
    expect(new Set(seen)).toEqual(new Set(all));
    // PK 유일성 — 유일하지 않으면 위 단언이 무의미해진다
    expect(new Set(all).size).toBe(all.length);
  });

  it('★ 폐지된 서버 페이징 파라미터는 400으로 거절한다 (S-10)', async () => {
    await expect(
      service.fetchRows({
        ...BASE_QUERY,
        page: 2,
      } as MmOutReqItemStatusQueryDto),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('조회기간 31일 초과는 400으로 거부한다', async () => {
    await expect(
      service.fetchRows({ reqDate: '20260601', reqDateTo: '20260731' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('조회기간 미입력은 400으로 거부한다', async () => {
    await expect(service.fetchRows({})).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
