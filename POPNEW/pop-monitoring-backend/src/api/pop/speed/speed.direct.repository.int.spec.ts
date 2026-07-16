// 실DB 통합(운영 .206/evdm, 조회만). 부트스트랩은 hed dashboard.int.spec 준거.
// 앵커: 2026-07-16 구조 프로브 (docs/superpowers/specs/2026-07-16-pop-speed-structure-probe.md)
//   CP(2) 흐름 14·세부공정 26 / 특장(3) 흐름 99·세부공정 239 / AT(4) 흐름 5·세부공정 21(42 조합)
//   CP 샤시탑재(277) 미종결 실적 11행 — 구버전은 294행으로 표시(팬아웃 26.7배)
//   미종결 화석(60일 무활동): CP 6/27 · 특장 2,234/2,776 · AT 11/11
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import * as sql from 'mssql';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { SpeedDirectRepository } from './speed.direct.repository';

jest.setTimeout(120000);

const CP = 2;

const stubLogger = (): PinoLogger =>
  ({
    setContext: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  }) as unknown as PinoLogger;

describe('speed.direct.repository (int)', () => {
  let app: INestApplication | null = null;
  let repo: SpeedDirectRepository;
  let mssql: MssqlService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [
        MssqlService,
        SpeedDirectRepository,
        { provide: PinoLogger, useValue: stubLogger() },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    repo = moduleRef.get(SpeedDirectRepository);
    mssql = moduleRef.get(MssqlService);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  describe('findFlowSpeeds — 3축 분리', () => {
    it('CP 30일: 흐름행>0, 세부공정 수>0, 리드타임 내림차순(표본없음 후순위)', async () => {
      const rows = await repo.findFlowSpeeds(CP, 30);
      expect(rows.length).toBeGreaterThan(0);
      for (const r of rows) {
        expect(r.procTypeSeq).toBeGreaterThan(0);
        expect(r.stepCount).toBeGreaterThan(0);
        expect(r.procTypeName).not.toMatch(/비가동|휴식/);
      }
      const withLead = rows.filter((r) => r.avgLeadDays !== null);
      for (let i = 1; i < withLead.length; i++) {
        expect(withLead[i].avgLeadDays!).toBeLessThanOrEqual(
          withLead[i - 1].avgLeadDays!,
        );
      }
      // 표본 없는 흐름은 항상 뒤
      const firstNull = rows.findIndex((r) => r.avgLeadDays === null);
      if (firstNull >= 0) {
        expect(
          rows.slice(firstNull).every((r) => r.avgLeadDays === null),
        ).toBe(true);
      }
    });

    it('교정 확증: 미종결행은 평균에 1건도 기여하지 않는다 (구버전 오염의 근원)', async () => {
      // 구버전은 `OR 미종결`로 2025년 잔재(평균 115일·최대 238일)를 평균에 섞었다.
      // 창보다 긴 리드타임 자체는 오염이 아니다(실제 장기 작업) — 오염은 "안 끝난 작업이
      // 소요일로 계산되는 것"이므로, 완료 0건인 흐름에 평균이 생기면 안 된다는 것이 참 기준.
      // 특장(3) 기준 — 미종결만 있는 흐름이 실재하는 사업부(미종결 2,776 중 화석 2,234, 실측)
      const rows = await repo.findFlowSpeeds(3, 90);
      const unfinishedOnly = rows.filter((r) => r.completedCount === 0);
      for (const r of unfinishedOnly) {
        expect(r.avgLeadDays).toBeNull();
        expect(r.maxLeadDays).toBeNull();
        expect(r.avgWorkHours).toBeNull();
      }
      // 그런 흐름이 실제로 존재해야 이 테스트가 의미를 가진다(미종결만 있는 흐름)
      const hasUnfinishedRows = unfinishedOnly.some(
        (r) => r.inProgressCount + r.waitingCount + r.fossilCount > 0,
      );
      expect(hasUnfinishedRows).toBe(true);
      for (const r of rows) {
        if (r.avgLeadDays !== null) expect(r.avgLeadDays).toBeGreaterThanOrEqual(0);
      }
    });

    it('체류/화석은 평균과 분리 — 화석은 waiting에 안 섞인다', async () => {
      const rows = await repo.findFlowSpeeds(CP, 30);
      for (const r of rows) {
        expect(r.waitingCount).toBeGreaterThanOrEqual(0);
        expect(r.fossilCount).toBeGreaterThanOrEqual(0);
        if (r.maxStayDays !== null) expect(r.maxStayDays).toBeGreaterThanOrEqual(0);
      }
      // 화석은 존재해야 한다(실측 CP 6건) — 0이면 화석 컷이 죽은 것
      expect(rows.reduce((s, r) => s + r.fossilCount, 0)).toBeGreaterThan(0);
    });

    it('실작업h: 표본이 있으면 0 초과, 상식 상한(24h×30일) 이내', async () => {
      const rows = await repo.findFlowSpeeds(CP, 30);
      const sampled = rows.filter((r) => r.workSampleN > 0);
      expect(sampled.length).toBeGreaterThan(0);
      for (const r of sampled) {
        expect(r.avgWorkHours).not.toBeNull();
        expect(r.avgWorkHours!).toBeGreaterThan(0);
        expect(r.avgWorkHours!).toBeLessThanOrEqual(720);
      }
    });
  });

  describe('findFlowSteps — 세부공정 흐름도', () => {
    it('CP 메인조립(267): 흐름도 순서대로, 계획 4단계가 모두 나온다', async () => {
      const steps = await repo.findFlowSteps(CP, 30, 267);
      expect(steps.length).toBeGreaterThanOrEqual(4);
      for (let i = 1; i < steps.length; i++) {
        expect(steps[i].procNo).toBeGreaterThanOrEqual(steps[i - 1].procNo);
      }
      for (const s of steps) {
        expect(s.procSeq).toBeGreaterThan(0);
        expect(s.procName.length).toBeGreaterThan(0);
      }
      // 실측 앵커: 유압시스템조립(468)이 1번, 서브스트럭처조립(469)이 2번
      const first = steps.find((s) => s.procSeq === 468);
      const second = steps.find((s) => s.procSeq === 469);
      expect(first?.procNo).toBe(1);
      expect(second?.procNo).toBe(2);
    });

    it('세부공정 축이 흐름 축보다 잘게 쪼갠다 (뭉갬 해소 실증)', async () => {
      const flows = await repo.findFlowSpeeds(CP, 30);
      const target = flows.find((f) => f.stepCount > 1);
      expect(target).toBeDefined();
      const steps = await repo.findFlowSteps(CP, 30, target!.procTypeSeq);
      expect(steps.length).toBeGreaterThanOrEqual(target!.stepCount);
    });
  });

  describe('findStepUnits — 팬아웃 교정', () => {
    it('4중키 조인 결과가 실적행 수와 정확히 일치 (구버전 26.7배 팬아웃 제거)', async () => {
      const flows = await repo.findFlowSpeeds(CP, 30);
      const target = flows.find(
        (f) => f.inProgressCount + f.waitingCount + f.fossilCount > 0,
      );
      expect(target).toBeDefined();
      const steps = await repo.findFlowSteps(CP, 30, target!.procTypeSeq);
      const step = steps.find(
        (s) => s.inProgressCount + s.waitingCount + s.fossilCount > 0,
      );
      expect(step).toBeDefined();

      const units = await repo.findStepUnits(
        CP,
        target!.procTypeSeq,
        step!.procSeq,
      );

      // 등가 기준: 조인 없는 원천 실적행 수 (팬아웃이 있으면 여기서 깨진다)
      const expected = await mssql
        .request()
        .input('FactUnit', sql.Int, CP)
        .input('ProcTypeSeq', sql.Int, target!.procTypeSeq)
        .input('ProcSeq', sql.Int, step!.procSeq)
        .query(`
          SELECT COUNT(*) AS n
          FROM EVDM_TPDPOPDailyWork W WITH(NOLOCK)
          WHERE W.CompanySeq = 1 AND W.FactUnit = @FactUnit
            AND W.ProcTypeSeq = @ProcTypeSeq AND W.ProcSeq = @ProcSeq
            AND (W.WorkStatus IS NULL OR W.WorkStatus NOT IN (2000278003, 2000278004))
        `);
      expect(units.length).toBe(
        (expected.recordset[0] as { n: number }).n as number,
      );
    });

    it('호기 목록 계약: 상태·화석 플래그·정렬(live 우선)', async () => {
      const flows = await repo.findFlowSpeeds(CP, 30);
      const target = flows.find(
        (f) => f.inProgressCount + f.waitingCount + f.fossilCount > 0,
      )!;
      const steps = await repo.findFlowSteps(CP, 30, target.procTypeSeq);
      const step = steps.find(
        (s) => s.inProgressCount + s.waitingCount + s.fossilCount > 0,
      )!;
      const units = await repo.findStepUnits(CP, target.procTypeSeq, step.procSeq);
      for (const u of units) {
        expect(['inProgress', 'waiting']).toContain(u.status);
        expect(u.stayDays).toBeGreaterThanOrEqual(0);
        expect(u.idleDays).toBeGreaterThanOrEqual(0);
        expect(typeof u.isFossil).toBe('boolean');
      }
      // live가 화석보다 먼저
      const firstFossil = units.findIndex((u) => u.isFossil);
      if (firstFossil >= 0) {
        expect(units.slice(firstFossil).every((u) => u.isFossil)).toBe(true);
      }
    });
  });

  describe('findBottlenecks — 공유 계약 유지 + 오염 교정', () => {
    it('shape 불변: 카운트 합=total, 소요일 내림차순 (overview 계약)', async () => {
      const rows = await repo.findBottlenecks(CP, 30);
      expect(rows.length).toBeGreaterThan(0);
      for (const r of rows) {
        expect(r.waitingCount + r.inProgressCount + r.completedCount).toBe(
          r.totalCount,
        );
        expect(r.avgWorkingDays).toBeGreaterThanOrEqual(0);
        expect(r.maxWorkingDays).toBeGreaterThanOrEqual(r.avgWorkingDays);
      }
      for (let i = 1; i < rows.length; i++) {
        expect(rows[i].avgWorkingDays).toBeLessThanOrEqual(
          rows[i - 1].avgWorkingDays,
        );
      }
    });

    it('오염 교정: 완료 0건 흐름은 소요일 0 — 미종결이 소요일로 둔갑하지 않는다', async () => {
      const rows = await repo.findBottlenecks(CP, 30);
      for (const r of rows) {
        if (r.completedCount === 0) {
          expect(r.avgWorkingDays).toBe(0);
          expect(r.maxWorkingDays).toBe(0);
        }
      }
    });

    it('기간 파라미터가 실제로 모집단을 바꾼다 (구버전은 OR분기로 무력화)', async () => {
      const [d7, d90] = await Promise.all([
        repo.findBottlenecks(CP, 7),
        repo.findBottlenecks(CP, 90),
      ]);
      const sum = (rs: { completedCount: number }[]) =>
        rs.reduce((s, r) => s + r.completedCount, 0);
      expect(sum(d90)).toBeGreaterThan(sum(d7));
    });
  });

  it('findWeeklyTrend(CP): 3개월 내 주차행, 완료수>0', async () => {
    const rows = await repo.findWeeklyTrend(CP);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(r.weekNum).toBeGreaterThanOrEqual(1);
      expect(r.weekNum).toBeLessThanOrEqual(53);
      expect(r.completedCount).toBeGreaterThan(0);
      expect(r.weekStart).toMatch(/^\d{8}$/);
    }
  });

  it('findCompletedLots(AT, 30d): 전공정완료로 완성 포착(>0), 최근순', async () => {
    const lots = await repo.findCompletedLots(4, 30);
    expect(lots.length).toBeGreaterThan(0);
    for (let i = 1; i < lots.length; i++) {
      expect(lots[i].completeDate <= lots[i - 1].completeDate).toBe(true);
    }
    for (const l of lots) {
      expect(l.completeDate).toMatch(/^\d{8}$/);
      expect(l.prodPlanSeq).toBeGreaterThan(0);
    }
  });
});
