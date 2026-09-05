// 총괄 무인증 쓰기 봉쇄 6번 항목 — at/pop-work-entry 쓰기 10경로의 회귀 장치.
// 설계 근거·파일명 규칙(.auth.spec.ts인 이유)은 `pop/base-location/base-location.auth.spec.ts` 머리주석 참조.
// (요약: package.json jest의 testPathIgnorePatterns가 `*.int.spec.ts`를 제외하므로,
//  기본 `npx jest`에서 반드시 잡혀야 하는 가드 회귀는 `.int`가 없는 이름으로 둔다.)
//
// 이 컨트롤러는 POP_WORKENTRY_WRITE_ENABLED가 ON인 채 가드가 0건이었다(2026-07-29 총괄 실측:
// 무쿠키 POST /work-save → 400 = DTO까지 도달 = 인증 계층 부재). 노출 표면이 10개로 가장 컸다.
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createHmac } from 'crypto';
import { PopWorkEntryController } from './pop-work-entry.controller';
import { PopWorkEntryService } from './pop-work-entry.service';

const SECRET = 'test-secret-auth-pop-work-entry';
const BASE = '/api/at/pop-work-entry';

const service = {
  // 쓰기 10종
  saveProcFlowChk: jest.fn().mockResolvedValue({ ok: true, rows: [] }),
  toggleProcFlowChk: jest.fn().mockResolvedValue({ ok: true, rows: [] }),
  deleteProcFlowChk: jest.fn().mockResolvedValue({ ok: true, rows: [] }),
  saveWork: jest.fn().mockResolvedValue({ ok: true, rows: [] }),
  deleteWorkers: jest.fn().mockResolvedValue({ ok: true, rows: [] }),
  saveProcError: jest.fn().mockResolvedValue({ ok: true, rows: [] }),
  cancelProcError: jest.fn().mockResolvedValue({ ok: true, rows: [] }),
  saveWorkerTime: jest.fn().mockResolvedValue({ ok: true, rows: [] }),
  saveDownTime: jest.fn().mockResolvedValue({ ok: true, rows: [] }),
  multiAction: jest.fn().mockResolvedValue({ ok: true, rows: [] }),
  // 역방향 회귀에 쓰는 조회
  fetchFactUnits: jest.fn().mockResolvedValue([]),
  fetchZones: jest.fn().mockResolvedValue([]),
  fetchPlans: jest.fn().mockResolvedValue([]),
  fetchProcs: jest.fn().mockResolvedValue([]),
  fetchProcFlowPlans: jest.fn().mockResolvedValue([]),
  fetchProcFlowEntries: jest.fn().mockResolvedValue([]),
  procFlowWriteStatus: jest.fn().mockReturnValue({ enabled: true }),
};

/** 가드가 걸려야 하는 쓰기 경로 10개 — 컨트롤러의 @Post 전수와 1:1로 대응한다. */
const WRITE_ROUTES: { path: string; method: keyof typeof service }[] = [
  { path: '/proc-flow-chk-save', method: 'saveProcFlowChk' },
  { path: '/proc-flow-chk-toggle', method: 'toggleProcFlowChk' },
  { path: '/proc-flow-chk-delete', method: 'deleteProcFlowChk' },
  { path: '/work-save', method: 'saveWork' },
  { path: '/worker-delete', method: 'deleteWorkers' },
  { path: '/proc-error', method: 'saveProcError' },
  { path: '/proc-error-cancel', method: 'cancelProcError' },
  { path: '/worker-time', method: 'saveWorkerTime' },
  { path: '/downtime', method: 'saveDownTime' },
  { path: '/multi/action', method: 'multiAction' },
];

function cookie(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  );
  const sig = createHmac('sha256', SECRET).update(body).digest('base64url');
  return `pop_sess=${body}.${sig}`;
}

describe('at/pop-work-entry 쓰기 인증 (PopSessionGuard)', () => {
  const OLD_SECRET = process.env.POPNEW_SESSION_SECRET;
  let app: INestApplication;

  beforeAll(async () => {
    // 미설정이면 verifyPopSession이 순수 Error를 던져 401이 아니라 500이 난다. 워커 프로세스
    // 안에서 파일 간에 새므로 afterAll에서 반드시 복원한다(pop-session.util.spec.ts 선례).
    process.env.POPNEW_SESSION_SECRET = SECRET;
    const mod = await Test.createTestingModule({
      controllers: [PopWorkEntryController],
      providers: [{ provide: PopWorkEntryService, useValue: service }],
    }).compile();
    app = mod.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    process.env.POPNEW_SESSION_SECRET = OLD_SECRET;
  });

  beforeEach(() => jest.clearAllMocks());

  describe.each(WRITE_ROUTES)('POST %s', ({ path, method }) => {
    it('쿠키 없음 → 401, 서비스 미도달', async () => {
      await request(app.getHttpServer())
        .post(`${BASE}${path}`)
        .send({})
        .expect(401);
      expect(service[method]).not.toHaveBeenCalled();
    });

    it('유효 payload여도 인증이 먼저다 → 401', async () => {
      // 방어 순서 고정: 인증(401)이 payload 검증(400)·쓰기게이트(403)보다 앞선다.
      // 총괄 실측에서 이 경로가 400을 돌려준 것이 곧 인증 계층 부재의 증거였다.
      await request(app.getHttpServer())
        .post(`${BASE}${path}`)
        .send({ rows: [{ prodPlanSeq: 1, templateSeq: 1, procTypeSeq: 1 }] })
        .expect(401);
      expect(service[method]).not.toHaveBeenCalled();
    });

    it('서명 위조 2-파트 토큰 → 401 (HMAC 검증 경로 도달)', async () => {
      // 3-파트 토큰은 verifyPopSession의 parts.length !== 2에서 조기 탈락해 서명 검증에
      // 도달조차 못 한다(QA R03-1 결함). 32바이트로 길이를 HMAC-SHA256과 맞춰 timingSafeEqual까지 민다.
      const body = Buffer.from(
        JSON.stringify({
          userSeq: 999,
          userName: 'x',
          userType: null,
          empSeq: 0,
        }),
        'utf8',
      ).toString('base64url');
      const badSig = Buffer.alloc(32, 7).toString('base64url');
      await request(app.getHttpServer())
        .post(`${BASE}${path}`)
        .set('Cookie', `pop_sess=${body}.${badSig}`)
        .send({ rows: [{ prodPlanSeq: 1 }] })
        .expect(401);
      expect(service[method]).not.toHaveBeenCalled();
    });

    it('유효 세션 → 가드 통과, 서비스 도달', async () => {
      await request(app.getHttpServer())
        .post(`${BASE}${path}`)
        .set(
          'Cookie',
          cookie({ userSeq: 603, userName: 'T10', userType: null, empSeq: 0 }),
        )
        .send({ rows: [{ prodPlanSeq: 1 }] })
        .expect((res) => {
          if (![200, 201].includes(res.status))
            throw new Error(`status ${res.status}`);
        });
      expect(service[method]).toHaveBeenCalledTimes(1);
    });
  });

  // 역방향 회귀: 누가 @UseGuards를 클래스 레벨로 올리면 여기가 깨진다.
  // 이 컨트롤러는 @Get이 18개라 클래스 레벨 승격의 피해가 가장 크다.
  describe('조회는 무인증 유지 (조회에 가드 금지)', () => {
    it.each([
      '/fact-units',
      '/zones',
      '/plans',
      '/procs',
      '/proc-flow-plans',
      '/proc-flow-entries',
      '/proc-flow-write-status',
    ])('GET %s → 200', async (path) => {
      await request(app.getHttpServer()).get(`${BASE}${path}`).expect(200);
    });
  });
});

// ---- 라인 전용 페이지 단말세션(kiosk) — @AllowKiosk 경계 회귀
// 스펙: docs/superpowers/specs/2026-09-05-pop-work-entry-line-pages-design.md §8
const KIOSK_ROUTES = WRITE_ROUTES.filter((r) => !r.path.startsWith('/proc-flow-chk'));
const ADMIN_ROUTES = WRITE_ROUTES.filter((r) => r.path.startsWith('/proc-flow-chk'));

describe('at/pop-work-entry 단말세션(kiosk) 경계', () => {
  const OLD_SECRET = process.env.POPNEW_SESSION_SECRET;
  let app: INestApplication;
  const kioskCookie = () =>
    cookie({ userSeq: 0, userName: 'POP 단말 · fe', userType: 'kiosk', empSeq: 0, kiosk: 'fe' });

  beforeAll(async () => {
    process.env.POPNEW_SESSION_SECRET = SECRET;
    const mod = await Test.createTestingModule({
      controllers: [PopWorkEntryController],
      providers: [{ provide: PopWorkEntryService, useValue: service }],
    }).compile();
    app = mod.createNestApplication();
    await app.init();
  });
  afterAll(async () => {
    await app.close();
    process.env.POPNEW_SESSION_SECRET = OLD_SECRET;
  });
  beforeEach(() => jest.clearAllMocks());

  it('현장 실적 쓰기 7경로에만 @AllowKiosk (3 관리 경로 제외)', () => {
    expect(KIOSK_ROUTES.map((r) => r.path)).toEqual([
      '/work-save', '/worker-delete', '/proc-error', '/proc-error-cancel',
      '/worker-time', '/downtime', '/multi/action',
    ]);
    expect(ADMIN_ROUTES).toHaveLength(3);
  });

  describe.each(KIOSK_ROUTES)('POST %s (현장 실적)', ({ path, method }) => {
    it('단말세션 → 가드 통과, 서비스 도달', async () => {
      const res = await request(app.getHttpServer())
        .post(`${BASE}${path}`)
        .set('Cookie', kioskCookie())
        .send({});
      expect(res.status).not.toBe(401);
      expect(service[method]).toHaveBeenCalled();
    });
  });

  describe.each(ADMIN_ROUTES)('POST %s (관리 쓰기)', ({ path, method }) => {
    it('단말세션 → 401, 서비스 미도달', async () => {
      await request(app.getHttpServer())
        .post(`${BASE}${path}`)
        .set('Cookie', kioskCookie())
        .send({})
        .expect(401);
      expect(service[method]).not.toHaveBeenCalled();
    });
  });
});
