// 실DB 통합(화면5): 서비스 결과 ↔ SP 직접 실행 전컬럼 동등성 (쓰기 없음, 조회만)
//   마스터 list = evdm_SPDPOPProcTemplateQuery, 디테일 detail(TemplateSeq) = evdm_SPDPOPProcTemplateItemQuery.
// 부트스트랩은 화면4 int spec(proc-type.int.spec.ts) 준거.
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { ProcTemplateRepository } from './proc-template.repository';
import { ProcTemplateService } from './proc-template.service';

jest.setTimeout(30000);

const createStubLogger = (): PinoLogger =>
  ({
    setContext: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  }) as unknown as PinoLogger;

/** 조회 봉투 8파라미터 바인딩(ServiceSeq 2003084 / PgmSeq 2003579). */
function bindQuery(rq: sql.Request, xml: string): void {
  rq.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
  rq.input('xmlFlags', sql.Int, 2);
  rq.input('ServiceSeq', sql.Int, 2003084);
  rq.input('WorkingTag', sql.NVarChar(10), 'Q');
  rq.input('CompanySeq', sql.Int, 1);
  rq.input('LanguageSeq', sql.Int, 1);
  rq.input('UserSeq', sql.Int, 0);
  rq.input('PgmSeq', sql.Int, 2003579);
}

describe('proc-template (int)', () => {
  let app: INestApplication | null = null;
  let service: ProcTemplateService;
  let mssql: MssqlService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [
        MssqlService,
        MetaCrudExecutor,
        ProcTemplateRepository,
        ProcTemplateService,
        { provide: PinoLogger, useValue: createStubLogger() },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();

    service = moduleRef.get(ProcTemplateService);
    mssql = moduleRef.get(MssqlService);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('마스터 list = evdm_SPDPOPProcTemplateQuery 전컬럼 일치 (5컬럼)', async () => {
    const via = await service.list('');

    const rq = mssql.request();
    bindQuery(
      rq,
      '<ROOT><DataBlock1><TemplateName></TemplateName></DataBlock1></ROOT>',
    );
    const direct = await rq.execute('evdm_SPDPOPProcTemplateQuery');
    const sorted = [...(direct.recordset as Record<string, unknown>[])].sort(
      (a, b) =>
        String(a.TemplateName ?? '').localeCompare(String(b.TemplateName ?? '')),
    );

    expect(via.length).toBe(sorted.length);
    expect(via.length).toBeGreaterThan(0);
    via.forEach((r, i) => expect(r).toEqual(sorted[i]));
    // 스펙 §2: 단일 결과셋 5컬럼
    expect(Object.keys(via[0]).sort()).toEqual(
      ['ClassName', 'ClassSeq', 'Remark', 'TemplateName', 'TemplateSeq'].sort(),
    );
  });

  it('디테일 detail = evdm_SPDPOPProcTemplateItemQuery 일치 (디테일 N>0 보장, 7컬럼)', async () => {
    // 첫 마스터의 디테일이 0행이면 0==0 공허통과 → Item이 실제 존재하는 TemplateSeq를 결정적으로 선택.
    const pick = await mssql
      .request()
      .query(
        'SELECT TOP 1 TemplateSeq FROM EVDM_TPDPOPTemplateItem WHERE CompanySeq = 1 GROUP BY TemplateSeq HAVING COUNT(*) > 0 ORDER BY COUNT(*) DESC',
      );
    const picked = pick.recordset?.[0] as { TemplateSeq?: unknown } | undefined;
    expect(picked?.TemplateSeq).toBeDefined();
    const templateSeq = Number(picked!.TemplateSeq);
    const via = await service.detail(templateSeq);

    const rq = mssql.request();
    bindQuery(
      rq,
      `<ROOT><DataBlock1><TemplateSeq>${templateSeq}</TemplateSeq></DataBlock1></ROOT>`,
    );
    const direct = await rq.execute('evdm_SPDPOPProcTemplateItemQuery');
    const sorted = [...(direct.recordset as Record<string, unknown>[])].sort(
      (a, b) => Number(a.Serl ?? 0) - Number(b.Serl ?? 0),
    );

    expect(via.length).toBe(sorted.length);
    expect(via.length).toBeGreaterThan(0);
    via.forEach((r, i) => expect(r).toEqual(sorted[i]));
    expect(Object.keys(via[0]).sort()).toEqual(
      ['IsLastProc', 'ProcNo', 'ProcTypeName', 'ProcTypeSeq', 'Serl', 'TemplateSeq', 'ToProcNo'].sort(),
    );
  });

  it('lookups: classes/procTypes 비어있지 않음 + 마스터 ClassSeq를 해석', async () => {
    const lk = await service.lookups();
    expect(lk.classes.length).toBeGreaterThan(0);
    // 스팟체크: 실제 템플릿의 ClassSeq가 classes(MajorSeq=2002)로 해석돼야 함(도메인 확정 실증).
    const master = await service.list('');
    const classSeq = Number(master[0].ClassSeq);
    expect(lk.classes.some((c) => Number(c.seq) === classSeq)).toBe(true);
    // 스팟체크: 디테일 ProcTypeSeq가 procTypes(EVDM_TPDPOPProcType)로 해석돼야 함.
    // recon §4의 "≈229"는 오류로 확인됨(실측: CompanySeq=1 전량 94행) — 하드코딩 대신
    // 동일 테스트 내에서 직접 COUNT(*)를 떠서 리포지토리 결과와 동등성으로 검증(데이터 증가에도 안전).
    const cnt = await mssql
      .request()
      .query(
        'SELECT COUNT(*) AS c FROM EVDM_TPDPOPProcType WHERE CompanySeq = 1',
      );
    expect(lk.procTypes.length).toBe(Number(cnt.recordset[0].c));
    expect(lk.procTypes.length).toBeGreaterThan(0);
  });
});
