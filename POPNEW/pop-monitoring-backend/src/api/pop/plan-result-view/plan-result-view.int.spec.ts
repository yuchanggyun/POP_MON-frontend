// 실DB 통합(화면10): 서비스 결과 ↔ SP 직접실행 전컬럼 동등(쓰기 0, 조회만).
// 하드코딩 키 금지 — 표본은 매 실행 시 .206에서 동적으로 취득(공허 통과 방지, 행수>0 단언).
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { PlanResultViewRepository } from './plan-result-view.repository';
import { PlanResultViewService } from './plan-result-view.service';

jest.setTimeout(30000);
const stub = (): PinoLogger =>
  ({ setContext: jest.fn(), debug: jest.fn(), error: jest.fn(), info: jest.fn(), warn: jest.fn() }) as unknown as PinoLogger;

const SERVICE_SEQ = 2003101; // registry.defaultServiceSeq — list 전용

function bind(rq: sql.Request, xml: string, serviceSeq: number): void {
  rq.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
  rq.input('xmlFlags', sql.Int, 2);
  rq.input('ServiceSeq', sql.Int, serviceSeq);
  rq.input('WorkingTag', sql.NVarChar(10), 'Q');
  rq.input('CompanySeq', sql.Int, 1);
  rq.input('LanguageSeq', sql.Int, 1);
  rq.input('UserSeq', sql.Int, 0);
  rq.input('PgmSeq', sql.Int, 2003597);
}

/** SP 내부 ORDER BY 의존 제거 — via/direct 양쪽에 동일 비교키(JSON 직렬화)로 대칭 정렬(화면5~9 int spec 선례). */
function sortRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  return [...rows].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
}

describe('plan-result-view (int)', () => {
  let app: INestApplication | null = null;
  let service: PlanResultViewService;
  let mssql: MssqlService;

  beforeAll(async () => {
    const m = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [MssqlService, MetaCrudExecutor, PlanResultViewRepository, PlanResultViewService, { provide: PinoLogger, useValue: stub() }],
    }).compile();
    app = m.createNestApplication();
    await app.init();
    service = m.get(PlanResultViewService);
    mssql = m.get(MssqlService);
  });
  afterAll(async () => { if (app) await app.close(); });

  it('list(ifDate=2000282001 시작일자) = evdm_SPDPOPProcPlanResultQuery 전컬럼 일치 (±3일 창, N>0)', async () => {
    // 표본: 최근 활성 POP 일별계획의 SrtDate → ±3일 창(행수>0 보장, recon §3 앵커=EVDM_TPDPOPDailyProdPlan).
    const top = await mssql.request().query(
      'SELECT TOP 1 SrtDate, ProdPlanSeq FROM EVDM_TPDPOPDailyProdPlan ORDER BY LastDateTime DESC',
    );
    expect(top.recordset.length).toBeGreaterThan(0);
    const srtRaw = top.recordset[0].SrtDate;
    const base = new Date(String(srtRaw).slice(0, 4) + '-' + String(srtRaw).slice(4, 6) + '-' + String(srtRaw).slice(6, 8));
    const ymd = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    const srtDate = ymd(new Date(base.getTime() - 3 * 86400000));
    const endDate = ymd(new Date(base.getTime() + 3 * 86400000));

    const via = await service.list({
      prodPlanNo: '', factUnit: 0, templateSeq: 0,
      srtDate, endDate, procTypeSeq: 0, ifDate: '2000282001',
    });

    const rq = mssql.request();
    bind(
      rq,
      `<ROOT><DataBlock1><ProdPlanNo></ProdPlanNo><FactUnit>0</FactUnit><TemplateSeq>0</TemplateSeq><SrtDate>${srtDate}</SrtDate><EndDate>${endDate}</EndDate><ProcTypeSeq>0</ProcTypeSeq><ifDate>2000282001</ifDate></DataBlock1></ROOT>`,
      SERVICE_SEQ,
    );
    const direct = await rq.execute('evdm_SPDPOPProcPlanResultQuery');
    const rows = direct.recordset as Record<string, unknown>[];
    expect(via.length).toBe(rows.length);
    expect(via.length).toBeGreaterThan(0);
    const sortedVia = sortRows(via);
    const sortedDirect = sortRows(rows);
    sortedVia.forEach((r, i) => expect(r).toEqual(sortedDirect[i]));
  });

  it('list(ifDate=2000282002 종료일자) = evdm_SPDPOPProcPlanResultQuery 전컬럼 일치 (±3일 창, N>0)', async () => {
    const top = await mssql.request().query(
      'SELECT TOP 1 EndDate, ProdPlanSeq FROM EVDM_TPDPOPDailyProdPlan ORDER BY LastDateTime DESC',
    );
    expect(top.recordset.length).toBeGreaterThan(0);
    const endRaw = top.recordset[0].EndDate;
    const base = new Date(String(endRaw).slice(0, 4) + '-' + String(endRaw).slice(4, 6) + '-' + String(endRaw).slice(6, 8));
    const ymd = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    const srtDate = ymd(new Date(base.getTime() - 3 * 86400000));
    const endDate = ymd(new Date(base.getTime() + 3 * 86400000));

    const via = await service.list({
      prodPlanNo: '', factUnit: 0, templateSeq: 0,
      srtDate, endDate, procTypeSeq: 0, ifDate: '2000282002',
    });

    const rq = mssql.request();
    bind(
      rq,
      `<ROOT><DataBlock1><ProdPlanNo></ProdPlanNo><FactUnit>0</FactUnit><TemplateSeq>0</TemplateSeq><SrtDate>${srtDate}</SrtDate><EndDate>${endDate}</EndDate><ProcTypeSeq>0</ProcTypeSeq><ifDate>2000282002</ifDate></DataBlock1></ROOT>`,
      SERVICE_SEQ,
    );
    const direct = await rq.execute('evdm_SPDPOPProcPlanResultQuery');
    const rows = direct.recordset as Record<string, unknown>[];
    expect(via.length).toBe(rows.length);
    expect(via.length).toBeGreaterThan(0);
    const sortedVia = sortRows(via);
    const sortedDirect = sortRows(rows);
    sortedVia.forEach((r, i) => expect(r).toEqual(sortedDirect[i]));
  });

  it('list ifDate 빈값 → 400 (recon §3: 그 외 값에서 SP WHERE가 통째로 거짓 → 조용한 0행 함정 차단)', async () => {
    await expect(service.list({
      prodPlanNo: '', factUnit: 0, templateSeq: 0,
      srtDate: '20260101', endDate: '20260108', procTypeSeq: 0, ifDate: '',
    })).rejects.toThrow();
  });

  it('lookups: factUnits/templates/procTypes 전부 비어있지 않음 (procTypes ~229행 기대 — recon §2 인용)', async () => {
    const lk = await service.lookups();
    expect(lk.factUnits.length).toBeGreaterThan(0);
    expect(lk.templates.length).toBeGreaterThan(0);
    expect(lk.procTypes.length).toBeGreaterThan(0);
  });
});
