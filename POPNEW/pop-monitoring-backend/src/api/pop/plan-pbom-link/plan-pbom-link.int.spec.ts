// 실DB 통합(화면8): 서비스 결과 ↔ SP 직접실행 전컬럼 동등(쓰기 0, 조회만).
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { PlanPbomLinkRepository } from './plan-pbom-link.repository';
import { PlanPbomLinkService } from './plan-pbom-link.service';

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
  rq.input('PgmSeq', sql.Int, 2003625);
}

/** SP 내부 ORDER BY 의존 제거 — via/direct 양쪽에 동일 비교키(JSON 직렬화)로 대칭 정렬(화면5/6/7 int spec 선례). */
function sortRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  return [...rows].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
}

describe('plan-pbom-link (int)', () => {
  let app: INestApplication | null = null;
  let service: PlanPbomLinkService;
  let mssql: MssqlService;

  beforeAll(async () => {
    const m = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [MssqlService, MetaCrudExecutor, PlanPbomLinkRepository, PlanPbomLinkService, { provide: PinoLogger, useValue: stub() }],
    }).compile();
    app = m.createNestApplication();
    await app.init();
    service = m.get(PlanPbomLinkService);
    mssql = m.get(MssqlService);
  });
  afterAll(async () => { if (app) await app.close(); });

  it('list = evdm_SPDPOPTempPBomQuery 전컬럼 일치 (전체조회, N>0)', async () => {
    const via = await service.list(0, 0);

    const rq = mssql.request();
    bind(rq, `<ROOT><DataBlock1><TemplateSeq>0</TemplateSeq><BizUnit>0</BizUnit></DataBlock1></ROOT>`, 2003136);
    const direct = await rq.execute('evdm_SPDPOPTempPBomQuery');
    const rows = direct.recordset as Record<string, unknown>[];
    expect(via.length).toBe(rows.length);
    expect(via.length).toBeGreaterThan(0);
    const sortedVia = sortRows(via);
    const sortedDirect = sortRows(rows);
    sortedVia.forEach((r, i) => expect(r).toEqual(sortedDirect[i]));
  });

  it('procTypes = evdm_SPDPOPProcTypeSpecQuery 전컬럼 일치 (list 첫 행에서 동적 TemplateSeq, N>0)', async () => {
    // 하드코딩 대신 list 결과 첫 행에서 TemplateSeq를 동적 취득.
    const list = await service.list(0, 0);
    expect(list.length).toBeGreaterThan(0);
    const templateSeq = Number((list[0] as { TemplateSeq?: unknown }).TemplateSeq);
    expect(templateSeq).toBeGreaterThan(0);

    const via = await service.procTypes(templateSeq);
    const rq = mssql.request();
    bind(rq, `<ROOT><DataBlock1><TemplateSeq>${templateSeq}</TemplateSeq></DataBlock1></ROOT>`, 2003113);
    const direct = await rq.execute('evdm_SPDPOPProcTypeSpecQuery');
    const rows = direct.recordset as Record<string, unknown>[];
    expect(via.length).toBe(rows.length);
    expect(via.length).toBeGreaterThan(0);
    const sortedVia = sortRows(via);
    const sortedDirect = sortRows(rows);
    sortedVia.forEach((r, i) => expect(r).toEqual(sortedDirect[i]));
  });

  it('items = evdm_SPDPOPPBomProcQuery2 전컬럼 일치 (list+procTypes 첫행에서 동적 TemplateSeq/POPProcTypeSeq, N>=0)', async () => {
    const list = await service.list(0, 0);
    expect(list.length).toBeGreaterThan(0);
    const templateSeq = Number((list[0] as { TemplateSeq?: unknown }).TemplateSeq);
    expect(templateSeq).toBeGreaterThan(0);

    const procTypes = await service.procTypes(templateSeq);
    expect(procTypes.length).toBeGreaterThan(0);
    const first = procTypes[0] as Record<string, unknown>;
    const popProcTypeSeq = Number(first.POPProcTypeSeq ?? first.ProcTypeSeq);
    expect(popProcTypeSeq).toBeGreaterThan(0);

    const via = await service.items(templateSeq, popProcTypeSeq);
    const rq = mssql.request();
    bind(
      rq,
      `<ROOT><DataBlock1><TemplateSeq>${templateSeq}</TemplateSeq><POPProcTypeSeq>${popProcTypeSeq}</POPProcTypeSeq></DataBlock1></ROOT>`,
      2003136,
    );
    const direct = await rq.execute('evdm_SPDPOPPBomProcQuery2');
    const rows = direct.recordset as Record<string, unknown>[];
    expect(via.length).toBe(rows.length);
    const sortedVia = sortRows(via);
    const sortedDirect = sortRows(rows);
    sortedVia.forEach((r, i) => expect(r).toEqual(sortedDirect[i]));
  });

  it('lookups: templates/bizUnits/procTypeMaster 비어있지 않음 (procTypeMaster ~128+행)', async () => {
    const lk = await service.lookups();
    expect(lk.templates.length).toBeGreaterThan(0);
    expect(lk.bizUnits.length).toBeGreaterThan(0);
    expect(lk.procTypeMaster.length).toBeGreaterThanOrEqual(128);
  });
});
