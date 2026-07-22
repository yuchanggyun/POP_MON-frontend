// 실DB 통합(재적용): .206 조회 전용(targets/preview), 쓰기 0.
// execute는 실제 DELETE/INSERT를 수반하므로 여기서 호출 금지 — Task 9 NET-ZERO 리허설에서
// describe.skip 해제 후 재실행한다. 게이트(403) 검증은 게이트 OFF일 때만 수행(DB 무접근 경로).
import { Test } from '@nestjs/testing';
import { ConfigModule, ConfigService } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import * as sql from 'mssql';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { TemplateVerRepository } from '../template-ver/template-ver.repository';
import { ApplyRepository } from './apply.repository';
import { ApplyService } from './apply.service';

jest.setTimeout(60000);
const stub = (): PinoLogger =>
  ({ setContext: jest.fn(), debug: jest.fn(), error: jest.fn(), info: jest.fn(), warn: jest.fn() }) as unknown as PinoLogger;

describe('apply (int)', () => {
  let app: INestApplication | null = null;
  let service: ApplyService;
  let mssql: MssqlService;
  let config: ConfigService;

  beforeAll(async () => {
    const m = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [
        MssqlService,
        ApplyRepository,
        TemplateVerRepository,
        ApplyService,
        { provide: PinoLogger, useValue: stub() },
      ],
    }).compile();
    app = m.createNestApplication();
    await app.init();
    service = m.get(ApplyService);
    mssql = m.get(MssqlService);
    config = m.get(ConfigService);
  });
  afterAll(async () => {
    if (app) await app.close();
  });

  /** 미수정(Change 0건)·단일 템플릿·구템플릿 일정 전행 조인 성립 계획 1건을 실데이터에서 고른다. */
  async function pickUnmodifiedPlan(): Promise<{
    popProcSeq: number;
    prodPlanSeq: number;
    templateSeq: number;
    steps: number;
  } | null> {
    const r = await mssql
      .request()
      .input('CompanySeq', sql.Int, 1)
      .query(`
        SELECT TOP 1 P.PoPProcSeq, P.ProdPlanSeq, MIN(P.TemplateSeq) AS TemplateSeq, COUNT(*) AS Steps
        FROM EVDM_TPDPOPDailyProdPlan P
        JOIN EVDM_TPDPOPTemplatePlan TP
          ON TP.CompanySeq = P.CompanySeq AND TP.TemplateSeq = P.TemplateSeq
         AND TP.TemplatProcNo = P.TemplatProcNo AND TP.ProcTypeSeq = P.ProcTypeSeq
         AND TP.ProcTypeProcNo = P.ProcTypeProcNo AND TP.ProcSeq = P.ProcSeq
        WHERE P.CompanySeq = @CompanySeq
          AND RTRIM(TP.WorkStrDay) NOT LIKE '%[^0-9]%' AND RTRIM(TP.WorkStrDay) <> ''
          AND RTRIM(TP.WorkEndDay) NOT LIKE '%[^0-9]%' AND RTRIM(TP.WorkEndDay) <> ''
          AND NOT EXISTS (SELECT 1 FROM EVDM_TPDPOPDailyProdPlanChange C
                           WHERE C.CompanySeq = P.CompanySeq AND C.PoPProcSeq = P.PoPProcSeq
                             AND C.ProdPlanSeq = P.ProdPlanSeq)
          -- 템플릿 전체가 오염값 없이 깨끗해야 preview가 통과한다(오염 템플릿은 400이 정상 동작)
          AND NOT EXISTS (SELECT 1 FROM EVDM_TPDPOPTemplatePlan D
                           WHERE D.CompanySeq = P.CompanySeq AND D.TemplateSeq = P.TemplateSeq
                             AND (RTRIM(D.WorkStrDay) LIKE '%[^0-9]%' OR RTRIM(D.WorkStrDay) = ''
                               OR RTRIM(D.WorkEndDay) LIKE '%[^0-9]%' OR RTRIM(D.WorkEndDay) = ''))
        GROUP BY P.PoPProcSeq, P.ProdPlanSeq
        HAVING COUNT(DISTINCT P.TemplateSeq) = 1 AND COUNT(*) >= 3
        ORDER BY P.PoPProcSeq DESC
      `);
    const row = r.recordset?.[0] as
      | { PoPProcSeq: number; ProdPlanSeq: number; TemplateSeq: number; Steps: number }
      | undefined;
    return row
      ? {
          popProcSeq: row.PoPProcSeq,
          prodPlanSeq: row.ProdPlanSeq,
          templateSeq: row.TemplateSeq,
          steps: Number(row.Steps),
        }
      : null;
  }

  it('targets: 예외 없이 반환하고, 각 항목은 latestVersion > version + 미시작 ≥1', async () => {
    const rows = await service.targets();
    expect(Array.isArray(rows)).toBe(true);
    // 운영 Ver는 계보당 v1('A')뿐이라 첫 개정·활성화 전까지 빈 목록이 정상(실측 42계보 전부 v1)
    for (const t of rows) {
      expect(t.latestVersion).toBeGreaterThan(t.version);
      expect(t.unstartedSteps).toBeGreaterThanOrEqual(1);
      expect(t.steps).toBe(t.startedSteps + t.unstartedSteps);
    }
  });

  it('preview(동일 템플릿 자기재적용): 합계 정합 kept+replaced+dropped = 현행 스텝 수, added=0', async () => {
    const plan = await pickUnmodifiedPlan();
    expect(plan).not.toBeNull();
    if (!plan) return;
    const p = await service.preview({
      prodPlanSeq: plan.prodPlanSeq,
      popProcSeq: plan.popProcSeq,
      toTemplateSeq: plan.templateSeq,
    });
    expect(p.fromTemplateSeq).toBe(plan.templateSeq);
    expect(p.kept + p.replaced + p.dropped).toBe(plan.steps);
    expect(p.added).toBe(0);
    expect(p.baseDate).toMatch(/^\d{8}$/);
  });

  it('preview(동일 템플릿·미수정 계획): 날짜 공식 라이브 재검증 — 모든 replace 스텝 newSrtDate === oldSrtDate', async () => {
    const plan = await pickUnmodifiedPlan();
    expect(plan).not.toBeNull();
    if (!plan) return;
    const p = await service.preview({
      prodPlanSeq: plan.prodPlanSeq,
      popProcSeq: plan.popProcSeq,
      toTemplateSeq: plan.templateSeq,
    });
    const replaces = p.steps.filter((s) => s.kind === 'replace');
    expect(replaces.length).toBeGreaterThan(0);
    for (const s of replaces) {
      expect(`serl${s.popProcSerl}:${s.newSrtDate}`).toBe(`serl${s.popProcSerl}:${s.oldSrtDate}`);
    }
  });

  it('execute: 게이트 OFF면 DB 접근 없이 403 (게이트 ON 환경에서는 검증 생략 — 실쓰기 방지)', async () => {
    if (config.get<string>('POP_META_APPLY_WRITE_ENABLED') === 'true') {
      console.warn('POP_META_APPLY_WRITE_ENABLED=true — 실쓰기 방지를 위해 이 검증을 건너뜁니다');
      return;
    }
    await expect(
      service.execute({ prodPlanSeq: 1, popProcSeq: 1, toTemplateSeq: 1 }),
    ).rejects.toMatchObject({ status: 403 });
  });

  // 실제 DELETE/INSERT/Change/insertApply를 수반 — Task 9에서 NET-ZERO 원상복구 절차
  // (신규 행 DELETE + 삭제 행 원복 INSERT + Change/Apply 행 정리) 승인 후 재실행한다.
  describe.skip('execute (쓰기 — Task 9 NET-ZERO 리허설 대기)', () => {
    it('유령 계획 1건에 재적용 → 사후검증 → 원상복구', async () => {
      // Task 9에서 구현.
    });
  });
});
