// 실DB 통합(화면6): 서비스 결과 ↔ SP 직접실행 전컬럼 동등(쓰기 0, 조회만).
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { ProcTemplatePlanRepository } from './proc-template-plan.repository';
import { ProcTemplatePlanService } from './proc-template-plan.service';

jest.setTimeout(30000);
const stub = (): PinoLogger =>
  ({ setContext: jest.fn(), debug: jest.fn(), error: jest.fn(), info: jest.fn(), warn: jest.fn() }) as unknown as PinoLogger;

function bind(rq: sql.Request, xml: string, serviceSeq: number): void {
  rq.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
  rq.input('xmlFlags', sql.Int, 2);
  rq.input('ServiceSeq', sql.Int, serviceSeq);
  rq.input('WorkingTag', sql.NVarChar(10), 'Q');
  rq.input('CompanySeq', sql.Int, 1);
  rq.input('LanguageSeq', sql.Int, 1);
  rq.input('UserSeq', sql.Int, 0);
  rq.input('PgmSeq', sql.Int, 2003606);
}

/** SP 내부 ORDER BY 의존 제거 — via/direct 양쪽에 동일 비교키(JSON 직렬화)로 대칭 정렬(화면5 int spec 선례). */
function sortRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  return [...rows].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
}

describe('proc-template-plan (int)', () => {
  let app: INestApplication | null = null;
  let service: ProcTemplatePlanService;
  let mssql: MssqlService;

  beforeAll(async () => {
    const m = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [MssqlService, MetaCrudExecutor, ProcTemplatePlanRepository, ProcTemplatePlanService, { provide: PinoLogger, useValue: stub() }],
    }).compile();
    app = m.createNestApplication();
    await app.init();
    service = m.get(ProcTemplatePlanService);
    mssql = m.get(MssqlService);
  });
  afterAll(async () => { if (app) await app.close(); });

  it('schedule = evdm_SPDPOPProcTemplatView 전컬럼 일치 (유효 TemplateSeq, N>0)', async () => {
    // Item 있는 TemplateSeq 결정적 선택(.206)
    const pick = await mssql.request().query(
      'SELECT TOP 1 TemplateSeq FROM EVDM_TPDPOPTemplatePlan WHERE CompanySeq=1 GROUP BY TemplateSeq HAVING COUNT(*)>0 ORDER BY COUNT(*) DESC');
    const templateSeq = Number((pick.recordset?.[0] as { TemplateSeq?: unknown })?.TemplateSeq);
    expect(templateSeq).toBeGreaterThan(0);
    const via = await service.schedule(templateSeq);

    const rq = mssql.request();
    bind(rq, `<ROOT><DataBlock1><TemplateSeq>${templateSeq}</TemplateSeq></DataBlock1></ROOT>`, 2003109);
    const direct = await rq.execute('evdm_SPDPOPProcTemplatView');
    const rows = direct.recordset as Record<string, unknown>[];
    expect(via.length).toBe(rows.length);
    expect(via.length).toBeGreaterThan(0);
    const sortedVia = sortRows(via);
    const sortedDirect = sortRows(rows);
    sortedVia.forEach((r, i) => expect(r).toEqual(sortedDirect[i]));
  });

  it('candidates = evdm_SPDPOPProcPlanQuery 전컬럼 일치 (유효 FactUnit/날짜창, ServiceSeq 2003098, N>0)', async () => {
    // ⚠ 빈 파라미터(FactUnit/SrtDate/EndDate 전부 '')는 SP의 `SP.SrtDate >= @SrtDate AND SP.SrtDate <= @EndDate`가
    // 강제조건(OR 없음)이라 빈 문자열 매칭 시 0행 → 공허통과(vacuous pass)가 되어 ServiceSeq 2003098 override
    // 배선/봉투가 틀려도 잡아내지 못함(리뷰 지적). Item.AssetSeq=2 조인 조건을 충족하는 실측 행 1건을
    // 결정적으로 선택해 그 FactUnit/SrtDate(=EndDate, 1일 폭)로 호출 → N>0 보장.
    const pick = await mssql.request().query(
      `SELECT TOP 1 SP.FactUnit, SP.SrtDate
       FROM _TPDMPSDailyProdPlan AS SP
       JOIN _TDAItem AS Item ON SP.CompanySeq = Item.CompanySeq AND SP.ItemSeq = Item.ItemSeq AND Item.AssetSeq = 2
       JOIN _TDAFactUnit AS Fact ON SP.CompanySeq = Fact.CompanySeq AND SP.FactUnit = Fact.FactUnit
       WHERE SP.CompanySeq = 1
       ORDER BY SP.ProdPlanSeq DESC`);
    const picked = pick.recordset?.[0] as { FactUnit?: unknown; SrtDate?: unknown } | undefined;
    expect(picked?.FactUnit).toBeDefined();
    const factUnit = Number(picked!.FactUnit);
    const srtDate = String(picked!.SrtDate).trim();

    const via = await service.candidates({ factUnit: String(factUnit), srtDate, endDate: srtDate });
    const rq = mssql.request();
    bind(rq, `<ROOT><DataBlock1><FactUnit>${factUnit}</FactUnit><SrtDate>${srtDate}</SrtDate><EndDate>${srtDate}</EndDate><ProdPlanNo></ProdPlanNo><ModelSeq>0</ModelSeq><ItemClassSeq>0</ItemClassSeq><TemplateSeq>0</TemplateSeq></DataBlock1></ROOT>`, 2003098);
    const direct = await rq.execute('evdm_SPDPOPProcPlanQuery');
    const rows = direct.recordset as Record<string, unknown>[];
    expect(via.length).toBe(rows.length);
    expect(via.length).toBeGreaterThan(0);
    const sortedVia = sortRows(via);
    const sortedDirect = sortRows(rows);
    sortedVia.forEach((r, i) => expect(r).toEqual(sortedDirect[i]));
  });

  it('lookups: 5리스트 비어있지 않음', async () => {
    const lk = await service.lookups();
    expect(lk.templates.length).toBeGreaterThan(0);
    expect(lk.procLocs.length).toBeGreaterThan(0);
    expect(lk.factUnits.length).toBeGreaterThan(0);
    expect(lk.itemClasses.length).toBeGreaterThan(0);
    // models(MajorSeq=2001) 실측 4,847행(.206) — 도메인 확정, best-effort 아닌 확정 단언으로 격상.
    expect(lk.models.length).toBeGreaterThan(0);
  });

  it('actual = evdm_SPDPOPProcTemplatPlan 전컬럼 일치 (유효 PoPProcSeq, N>0)', async () => {
    // EVDM_TPDPOPDailyProdPlan에서 실제 존재하는 PoPProcSeq를 결정적으로 선택(.206).
    const pick = await mssql.request().query(
      'SELECT TOP 1 PoPProcSeq FROM EVDM_TPDPOPDailyProdPlan WHERE CompanySeq=1 GROUP BY PoPProcSeq HAVING COUNT(*)>0 ORDER BY COUNT(*) DESC');
    const popProcSeq = Number((pick.recordset?.[0] as { PoPProcSeq?: unknown })?.PoPProcSeq);
    expect(popProcSeq).toBeGreaterThan(0);
    const via = await service.actual(popProcSeq);

    const rq = mssql.request();
    // registry actual은 serviceSeq override 없음 → defaultServiceSeq 2003109 사용.
    bind(rq, `<ROOT><DataBlock1><PoPProcSeq>${popProcSeq}</PoPProcSeq></DataBlock1></ROOT>`, 2003109);
    const direct = await rq.execute('evdm_SPDPOPProcTemplatPlan');
    const rows = direct.recordset as Record<string, unknown>[];
    expect(via.length).toBe(rows.length);
    expect(via.length).toBeGreaterThan(0);
    const sortedVia = sortRows(via);
    const sortedDirect = sortRows(rows);
    sortedVia.forEach((r, i) => expect(r).toEqual(sortedDirect[i]));
  });
});
