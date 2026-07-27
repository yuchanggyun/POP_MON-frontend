// 실DB 통합(화면7): 서비스 결과 ↔ SP 직접실행 전컬럼 동등(쓰기 0, 조회만).
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { ProcSpecRepository } from './proc-spec.repository';
import { ProcSpecService } from './proc-spec.service';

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
  rq.input('PgmSeq', sql.Int, 2003612);
}

/** SP 내부 ORDER BY 의존 제거 — via/direct 양쪽에 동일 비교키(JSON 직렬화)로 대칭 정렬(화면5/6 int spec 선례). */
function sortRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  return [...rows].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
}

describe('proc-spec (int)', () => {
  let app: INestApplication | null = null;
  let service: ProcSpecService;
  let mssql: MssqlService;

  beforeAll(async () => {
    const m = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [MssqlService, MetaCrudExecutor, ProcSpecRepository, ProcSpecService, { provide: PinoLogger, useValue: stub() }],
    }).compile();
    app = m.createNestApplication();
    await app.init();
    service = m.get(ProcSpecService);
    mssql = m.get(MssqlService);
  });
  afterAll(async () => { if (app) await app.close(); });

  it('list = evdm_SPDPOPTempSpecQuery 전컬럼 일치 (전체조회, master baseline ~61행)', async () => {
    const via = await service.list(0, 0);

    const rq = mssql.request();
    bind(rq, `<ROOT><DataBlock1><TemplateSeq>0</TemplateSeq><BizUnit>0</BizUnit></DataBlock1></ROOT>`, 2003113);
    const direct = await rq.execute('evdm_SPDPOPTempSpecQuery');
    const rows = direct.recordset as Record<string, unknown>[];
    expect(via.length).toBe(rows.length);
    expect(via.length).toBeGreaterThan(0);
    const sortedVia = sortRows(via);
    const sortedDirect = sortRows(rows);
    sortedVia.forEach((r, i) => expect(r).toEqual(sortedDirect[i]));
  });

  it('procTypes = evdm_SPDPOPProcTypeSpecQuery 전컬럼 일치 (list 첫 행에서 동적 TemplateSeq, N>0)', async () => {
    // 하드코딩 대신 list 결과 첫 행에서 TemplateSeq를 동적 취득(recon §2: SSNew→SSNew2 드릴 체인).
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

  it('items = evdm_SPDPOPProcItemSpecQuery 전컬럼 일치 (procTypes에서 동적 ProcTypeSeq>0, N>0)', async () => {
    // TemplateSeq는 EVDM_TPDPOPProcSpec에서 실데이터 존재가 보장된 값을 결정적으로 선택(.206).
    // ⚠ EVDM_TPDPOPProcSpec에는 CompanySeq 컬럼이 없다(sys.columns 실측) — WHERE CompanySeq=1을 걸면
    // "Invalid column name 'CompanySeq'" 오류. 해당 컬럼 없이 조회.
    const pick = await mssql.request().query(
      'SELECT TOP 1 TemplateSeq, ProcTypeSeq FROM EVDM_TPDPOPProcSpec GROUP BY TemplateSeq, ProcTypeSeq HAVING COUNT(*)>0 ORDER BY COUNT(*) DESC');
    const picked = pick.recordset?.[0] as { TemplateSeq?: unknown; ProcTypeSeq?: unknown } | undefined;
    const templateSeq = Number(picked?.TemplateSeq);
    const procTypeSeq = Number(picked?.ProcTypeSeq);
    expect(templateSeq).toBeGreaterThan(0);
    expect(procTypeSeq).toBeGreaterThan(0);

    const via = await service.items(templateSeq, procTypeSeq);
    const rq = mssql.request();
    bind(rq, `<ROOT><DataBlock2><TemplateSeq>${templateSeq}</TemplateSeq><ProcTypeSeq>${procTypeSeq}</ProcTypeSeq></DataBlock2></ROOT>`, 2003113);
    const direct = await rq.execute('evdm_SPDPOPProcItemSpecQuery');
    const rows = direct.recordset as Record<string, unknown>[];
    expect(via.length).toBe(rows.length);
    expect(via.length).toBeGreaterThan(0);
    const sortedVia = sortRows(via);
    const sortedDirect = sortRows(rows);
    sortedVia.forEach((r, i) => expect(r).toEqual(sortedDirect[i]));
  });

  it('lookups: templates/bizUnits 비어있지 않음', async () => {
    const lk = await service.lookups();
    expect(lk.templates.length).toBeGreaterThan(0);
    expect(lk.bizUnits.length).toBeGreaterThan(0);
  });

  it('specDetail: list 첫 행 SpecSeq로 필터한 Evdm_TPDSpecD 카탈로그 비어있지 않음, specSeq<=0이면 빈배열', async () => {
    const list = await service.list(0, 0);
    const specSeq = Number((list[0] as { SpecSeq?: unknown }).SpecSeq);
    expect(specSeq).toBeGreaterThan(0);
    const rows = await service.specDetail(specSeq);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0]).toHaveProperty('SpecSerl');
    expect(rows[0]).toHaveProperty('ControlNo');
    expect(rows[0]).toHaveProperty('SpecDetailName');
    expect(rows[0]).toHaveProperty('SpecDetailNameK');

    const empty = await service.specDetail(0);
    expect(empty).toEqual([]);
  });
});
