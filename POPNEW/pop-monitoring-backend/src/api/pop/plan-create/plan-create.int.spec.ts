// 실DB 통합(화면9): 서비스 결과 ↔ SP 직접실행 전컬럼 동등(쓰기 0, 조회만).
// 하드코딩 키 금지 — 표본은 매 실행 시 .206에서 동적으로 취득(공허 통과 방지, 행수>0 단언).
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { PlanCreateRepository } from './plan-create.repository';
import { PlanCreateService } from './plan-create.service';

jest.setTimeout(30000);
const stub = (): PinoLogger =>
  ({ setContext: jest.fn(), debug: jest.fn(), error: jest.fn(), info: jest.fn(), warn: jest.fn() }) as unknown as PinoLogger;

const SERVICE_SEQ = 2003109; // registry.defaultServiceSeq — list/drillExisting/drillPreview 공용

function bind(rq: sql.Request, xml: string, serviceSeq: number): void {
  rq.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
  rq.input('xmlFlags', sql.Int, 2);
  rq.input('ServiceSeq', sql.Int, serviceSeq);
  rq.input('WorkingTag', sql.NVarChar(10), 'Q');
  rq.input('CompanySeq', sql.Int, 1);
  rq.input('LanguageSeq', sql.Int, 1);
  rq.input('UserSeq', sql.Int, 0);
  rq.input('PgmSeq', sql.Int, 2003590);
}

/** SP 내부 ORDER BY 의존 제거 — via/direct 양쪽에 동일 비교키(JSON 직렬화)로 대칭 정렬(화면5/6/7/8 int spec 선례). */
function sortRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  return [...rows].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
}

function ymd(d: Date): string {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

describe('plan-create (int)', () => {
  let app: INestApplication | null = null;
  let service: PlanCreateService;
  let mssql: MssqlService;

  beforeAll(async () => {
    const m = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [MssqlService, MetaCrudExecutor, PlanCreateRepository, PlanCreateService, { provide: PinoLogger, useValue: stub() }],
    }).compile();
    app = m.createNestApplication();
    await app.init();
    service = m.get(PlanCreateService);
    mssql = m.get(MssqlService);
  });
  afterAll(async () => { if (app) await app.close(); });

  it('list = evdm_SPDPOPProcPlanQuery 전컬럼 일치 (활성 계획의 SrtDate 창, N>0)', async () => {
    // 표본: 최근 활성 PoPProcSeq/ProdPlanSeq → 그 마스터의 SrtDate로 단일일 창 구성(SP.SrtDate=마스터 SrtDate이므로 ≥1행 보장).
    const top = await mssql.request().query(
      'SELECT TOP 1 PoPProcSeq, ProdPlanSeq FROM EVDM_TPDPOPDailyProdPlan ORDER BY LastDateTime DESC',
    );
    expect(top.recordset.length).toBeGreaterThan(0);
    const prodPlanSeq = Number(top.recordset[0].ProdPlanSeq);

    const masterRq = mssql.request();
    masterRq.input('prodPlanSeq', sql.Int, prodPlanSeq);
    const master = await masterRq.query(
      'SELECT SrtDate FROM _TPDMPSDailyProdPlan WHERE ProdPlanSeq = @prodPlanSeq',
    );
    expect(master.recordset.length).toBeGreaterThan(0);
    const srtDate = String(master.recordset[0].SrtDate);

    const via = await service.list({
      factUnit: 0, srtDate, endDate: srtDate,
      prodPlanNo: '', modelSeq: 0, templateSeq: 0, itemClassSeq: 0,
    });

    const rq = mssql.request();
    bind(
      rq,
      `<ROOT><DataBlock1><FactUnit>0</FactUnit><SrtDate>${srtDate}</SrtDate><EndDate>${srtDate}</EndDate><ProdPlanNo></ProdPlanNo><ModelSeq>0</ModelSeq><TemplateSeq>0</TemplateSeq><ItemClassSeq>0</ItemClassSeq></DataBlock1></ROOT>`,
      SERVICE_SEQ,
    );
    const direct = await rq.execute('evdm_SPDPOPProcPlanQuery');
    const rows = direct.recordset as Record<string, unknown>[];
    expect(via.length).toBe(rows.length);
    expect(via.length).toBeGreaterThan(0);
    const sortedVia = sortRows(via);
    const sortedDirect = sortRows(rows);
    sortedVia.forEach((r, i) => expect(r).toEqual(sortedDirect[i]));
  });

  it('drillExisting = evdm_SPDPOPProcTemplatPlan 전컬럼 일치 (최근 활성 PoPProcSeq, N>0)', async () => {
    const top = await mssql.request().query(
      'SELECT TOP 1 PoPProcSeq FROM EVDM_TPDPOPDailyProdPlan ORDER BY LastDateTime DESC',
    );
    expect(top.recordset.length).toBeGreaterThan(0);
    const poPProcSeq = Number(top.recordset[0].PoPProcSeq);
    expect(poPProcSeq).toBeGreaterThan(0);

    const via = await service.drillExisting(poPProcSeq);

    const rq = mssql.request();
    bind(rq, `<ROOT><DataBlock1><PoPProcSeq>${poPProcSeq}</PoPProcSeq></DataBlock1></ROOT>`, SERVICE_SEQ);
    const direct = await rq.execute('evdm_SPDPOPProcTemplatPlan');
    const rows = direct.recordset as Record<string, unknown>[];
    expect(via.length).toBe(rows.length);
    expect(via.length).toBeGreaterThan(0);
    const sortedVia = sortRows(via);
    const sortedDirect = sortRows(rows);
    sortedVia.forEach((r, i) => expect(r).toEqual(sortedDirect[i]));
  });

  it('drillPreview = evdm_SPDPOPProcTemplatViewPlan 전컬럼 일치 (임의 템플릿+오늘 날짜, N>0)', async () => {
    // Important-2: 표본 결정화 — 계획(TemplatePlan)이 실제로 존재하는 템플릿만 골라 evdm_SPDPOPProcTemplatViewPlan이
    // 항상 N>0을 반환하도록 보장한다(계획 없는 템플릿을 뽑으면 공허 통과 위험). 리터럴 없이 파라미터화 불요.
    const top = await mssql.request().query(
      `SELECT TOP 1 t.TemplateSeq FROM EVDM_TPDPOPTemplate t WHERE t.CompanySeq=1
       AND EXISTS (SELECT 1 FROM EVDM_TPDPOPTemplatePlan p WHERE p.TemplateSeq=t.TemplateSeq)
       ORDER BY t.TemplateSeq`,
    );
    expect(top.recordset.length).toBeGreaterThan(0);
    const templateSeq = Number(top.recordset[0].TemplateSeq);
    expect(templateSeq).toBeGreaterThan(0);
    const procSrtDate = ymd(new Date());

    const via = await service.drillPreview(templateSeq, procSrtDate);

    const rq = mssql.request();
    bind(
      rq,
      `<ROOT><DataBlock2><TemplateSeq>${templateSeq}</TemplateSeq><ProcSrtDate>${procSrtDate}</ProcSrtDate></DataBlock2></ROOT>`,
      SERVICE_SEQ,
    );
    const direct = await rq.execute('evdm_SPDPOPProcTemplatViewPlan');
    const rows = direct.recordset as Record<string, unknown>[];
    expect(via.length).toBe(rows.length);
    expect(via.length).toBeGreaterThan(0);
    const sortedVia = sortRows(via);
    const sortedDirect = sortRows(rows);
    sortedVia.forEach((r, i) => expect(r).toEqual(sortedDirect[i]));
  });

  it('lookups: factUnits/templates/itemClasses/procLocations/models 전부 비어있지 않음 (원본충실 복원: itemClasses MajorSeq=2002, models MajorSeq=2001 단독)', async () => {
    const lk = await service.lookups();
    expect(lk.factUnits.length).toBeGreaterThan(0);
    expect(lk.templates.length).toBeGreaterThan(0);
    expect(lk.itemClasses.length).toBeGreaterThan(0);
    expect(lk.procLocations.length).toBeGreaterThan(0);
    expect(lk.models.length).toBeGreaterThan(0);
  });
});
