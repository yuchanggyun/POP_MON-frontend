// 실DB 통합(스튜디오): .206 조회 전용(GET templates/detail), 쓰기 0.
// Ver 사이드카는 DDL 실행+42 v1행 백필 완료(2026-07-22) 상태이므로 version은 항상 non-null이어야 한다.
// revise/activate(쓰기)는 NET-ZERO 원상복구 절차가 필요해 Task 9에서 재실행 — 여기선 it.skip.
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { MetaCrudExecutor } from '../../meta-crud/meta-crud.executor';
import { ProcTemplateRepository } from '../../proc-template/proc-template.repository';
import { ProcTemplateService } from '../../proc-template/proc-template.service';
import { ProcTemplatePlanRepository } from '../../proc-template-plan/proc-template-plan.repository';
import { ProcTemplatePlanService } from '../../proc-template-plan/proc-template-plan.service';
import { HubRepository } from '../hub/hub.repository';
import { TemplateVerRepository } from '../template-ver/template-ver.repository';
import { StudioService } from './studio.service';

jest.setTimeout(30000);
const stub = (): PinoLogger =>
  ({ setContext: jest.fn(), debug: jest.fn(), error: jest.fn(), info: jest.fn(), warn: jest.fn() }) as unknown as PinoLogger;

describe('studio (int)', () => {
  let app: INestApplication | null = null;
  let service: StudioService;
  let mssql: MssqlService;

  beforeAll(async () => {
    const m = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [
        MssqlService,
        MetaCrudExecutor,
        ProcTemplateRepository,
        ProcTemplateService,
        ProcTemplatePlanRepository,
        ProcTemplatePlanService,
        HubRepository,
        TemplateVerRepository,
        StudioService,
        { provide: PinoLogger, useValue: stub() },
      ],
    }).compile();
    app = m.createNestApplication();
    await app.init();
    service = m.get(StudioService);
    mssql = m.get(MssqlService);
  });
  afterAll(async () => { if (app) await app.close(); });

  it('templates: DDL 백필 완료 — 결과가 비지 않고 모든 버전 항목의 version이 non-null(>=1)이다', async () => {
    const groups = await service.templates();
    expect(groups.length).toBeGreaterThan(0);
    const allVersions = groups.flatMap((g) => g.versions);
    expect(allVersions.length).toBeGreaterThan(0);
    for (const v of allVersions) {
      expect(v.version).not.toBeNull();
      expect(v.version).toBeGreaterThanOrEqual(1);
    }
  });

  it('detail: 실사용 TemplateSeq(허브 usage 상위권)로 조회 시 items/schedule/violations를 반환한다', async () => {
    const groups = await service.templates();
    const flat = groups.flatMap((g) => g.versions).sort((a, b) => b.planCount - a.planCount);
    const target = flat[0];
    expect(target).toBeDefined();

    const result = await service.detail(target.templateSeq);
    expect(Array.isArray(result.items)).toBe(true);
    expect(Array.isArray(result.schedule)).toBe(true);
    expect(Array.isArray(result.violations)).toBe(true);
  });

  // revise/activate는 실제 INSERT/UPDATE(Ver 사이드카 + 화면5/6 SP 체인)를 수반 — NET-ZERO 원상복구
  // 절차(신구 양쪽 D 계단삭제 + Ver 행 DELETE)가 확정되는 Task 9에서 승인 후 재실행한다.
  describe.skip('revise/activate (쓰기 — Task 9 NET-ZERO 재실행 대기)', () => {
    it('유령 템플릿 1건으로 revise→activate→구버전 keep 확인 후 원상복구', async () => {
      // Task 9에서 구현.
    });
  });
});
