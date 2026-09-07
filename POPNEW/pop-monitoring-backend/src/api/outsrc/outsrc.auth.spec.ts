/**
 * 외주 API 인증 경계 회귀 장치.
 *
 * 이 설계에는 로그인이 없다 — URL 이 곧 자격증명이다. 그래서 「누가 무엇에 닿는가」를
 * 문서가 아니라 **실행되는 테스트**로 고정한다. 정적 스캔은 이 계층을 두 번 놓친 전례가 있다
 * (`pop-virt-work-entry.auth.spec.ts` 머리말 참조).
 *
 * 고정하는 계약:
 *   ① 외주 세션은 `@AllowOutsrc()` 가 붙은 핸들러에서만 통과한다 (기본값 거부)
 *   ② kiosk 세션은 이 컨트롤러 어디에도 닿지 못한다 — `@AllowKiosk` 를 재사용하지 않았다
 *   ③ 복수 클레임(kiosk+outsrc)은 조용히 한쪽으로 판정되지 않고 401
 *   ④ 사내 로그인 세션은 **화면 식별자(slug)를 보낼 때만** 통과한다 — 미들웨어가
 *      로그인 사용자에게는 외주 세션을 발급하지 않으므로 구역을 알 방법이 그것뿐이다.
 *      slug 가 없으면 401(어느 화면인지 모른다). 이 경로로 들어온 입력에는 업체 귀속을 남기지 않는다.
 *   ⑤ 요청은 구역·업체·사업부·작업자·사용자·시각을 **주장할 수 없다**(400)
 */
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createHmac } from 'crypto';
import { OutsrcController } from './outsrc.controller';
import { OutsrcService } from './outsrc.service';

const SECRET = 'test-secret-auth-outsrc';
const BASE = '/api/outsrc';

const service = {
  fetchVirtOrders: jest.fn().mockResolvedValue([]),
  fetchVirtProcs: jest.fn().mockResolvedValue([]),
  fetchVirtWorkers: jest.fn().mockResolvedValue([]),
  assertWorkInZone: jest.fn().mockResolvedValue(undefined),
  fetchStatus: jest.fn().mockResolvedValue([]),
  workSave: jest.fn().mockResolvedValue({ virtWorkSeq: 1 }),
  workerSave: jest.fn().mockResolvedValue({ ok: true }),
  setComplete: jest.fn().mockResolvedValue({ done: true, updated: 7, total: 7, withWork: 7 }),
};

/** 이 컨트롤러의 @Get 전수 — 하나라도 늘면 여기 등재해야 한다 */
const READ_ROUTES: {
  path: string;
  method: keyof typeof service;
  query: string;
}[] = [
  { path: '/virt-orders', method: 'fetchVirtOrders', query: '' },
  { path: '/virt-procs', method: 'fetchVirtProcs', query: '?virtOrderSeq=1' },
  { path: '/virt-workers', method: 'fetchVirtWorkers', query: '?virtWorkSeq=1' },
  { path: '/status-procs', method: 'fetchStatus', query: '' },
];

function cookie(payload: Record<string, unknown>): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = createHmac('sha256', SECRET).update(body).digest('base64url');
  return `pop_sess=${body}.${sig}`;
}

const LOGIN = { userSeq: 603, userName: '관리자', userType: null, empSeq: 1 };
const OUTSRC_CLAIM = {
  slug: 'sunghyun-jegwan',
  vendorKey: 'sunghyun',
  procLocSeq: 97,
};
const outsrcCookie = () => cookie({ ...LOGIN, outsrc: OUTSRC_CLAIM });
const kioskCookie = () => cookie({ ...LOGIN, kiosk: 'cp-fab' });
const loginCookie = () => cookie(LOGIN);
const bothCookie = () =>
  cookie({ ...LOGIN, kiosk: 'cp-fab', outsrc: OUTSRC_CLAIM });

describe('outsrc API 인증 경계', () => {
  const OLD_SECRET = process.env.POPNEW_SESSION_SECRET;
  let app: INestApplication;

  beforeAll(async () => {
    process.env.POPNEW_SESSION_SECRET = SECRET;
    const mod = await Test.createTestingModule({
      controllers: [OutsrcController],
      providers: [{ provide: OutsrcService, useValue: service }],
    }).compile();
    app = mod.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    process.env.POPNEW_SESSION_SECRET = OLD_SECRET;
  });

  beforeEach(() => jest.clearAllMocks());

  describe.each(READ_ROUTES)('GET %s', ({ path, method, query }) => {
    const url = () => `${BASE}${path}${query}`;

    it('쿠키 없음 → 401, 서비스 미도달', async () => {
      await request(app.getHttpServer()).get(url()).expect(401);
      expect(service[method]).not.toHaveBeenCalled();
    });

    it('서명 위조 → 401', async () => {
      const body = Buffer.from(
        JSON.stringify({ ...LOGIN, outsrc: OUTSRC_CLAIM }),
        'utf8',
      ).toString('base64url');
      await request(app.getHttpServer())
        .get(url())
        .set('Cookie', `pop_sess=${body}.deadbeef`)
        .expect(401);
      expect(service[method]).not.toHaveBeenCalled();
    });

    it('외주 세션 → 통과', async () => {
      await request(app.getHttpServer())
        .get(url())
        .set('Cookie', outsrcCookie())
        .expect(200);
      expect(service[method]).toHaveBeenCalled();
    });

    it('🔴 로그인 세션 + slug 없음 → 401 — 어느 화면인지 모르면 막는다', async () => {
      // 로그인 세션에는 구역이 없다. slug 마저 없으면 필터 축이 사라지므로 거부한다.
      await request(app.getHttpServer())
        .get(url())
        .set('Cookie', loginCookie())
        .expect(401);
      expect(service[method]).not.toHaveBeenCalled();
    });

    it('🔴 kiosk 세션 → 401 — @AllowKiosk 를 재사용하지 않았다', async () => {
      await request(app.getHttpServer())
        .get(url())
        .set('Cookie', kioskCookie())
        .expect(401);
      expect(service[method]).not.toHaveBeenCalled();
    });

    it('🔴 복수 클레임(kiosk+outsrc) → 401 — 조용히 한쪽으로 판정하지 않는다', async () => {
      await request(app.getHttpServer())
        .get(url())
        .set('Cookie', bothCookie())
        .expect(401);
      expect(service[method]).not.toHaveBeenCalled();
    });
  });

  it('세션 구역이 서비스로 전달된다 — 요청 파라미터가 아니라 세션에서 온다', async () => {
    await request(app.getHttpServer())
      .get(`${BASE}/virt-procs?virtOrderSeq=1`)
      .set('Cookie', outsrcCookie())
      .expect(200);
    expect(service.fetchVirtProcs).toHaveBeenCalledWith(
      expect.objectContaining({ procLocSeq: 97, vendorKey: 'sunghyun' }),
      expect.objectContaining({ virtOrderSeq: 1 }),
    );
  });

  it('🔴 요청으로 구역·업체를 주장하면 400 — 서비스에 닿지 못한다', async () => {
    // 전역 파이프는 whitelist 가 없어 알 수 없는 속성을 그대로 흘린다.
    // 이 컨트롤러는 forbidNonWhitelisted 로 아예 거부한다.
    await request(app.getHttpServer())
      .get(`${BASE}/virt-procs?virtOrderSeq=1&procLocSeq=103&vendorKey=dongyeon`)
      .set('Cookie', outsrcCookie())
      .expect(400);
    expect(service.fetchVirtProcs).not.toHaveBeenCalled();
  });

  it('🔴 factUnit 을 요청으로 바꿀 수 없다 → 400', async () => {
    await request(app.getHttpServer())
      .get(`${BASE}/virt-orders?factUnit=3`)
      .set('Cookie', outsrcCookie())
      .expect(400);
    expect(service.fetchVirtOrders).not.toHaveBeenCalled();
  });

  it('허용된 조회 조건은 정상 통과한다 — 과잉차단도 사고다', async () => {
    await request(app.getHttpServer())
      .get(`${BASE}/virt-orders?status=1&fromDate=20260901&toDate=20260930`)
      .set('Cookie', outsrcCookie())
      .expect(200);
    // fetchVirtOrders(ctx, q) — 첫 인자는 세션 컨텍스트다
    const [, q] = service.fetchVirtOrders.mock.calls[0];
    expect(q).toEqual({ status: 1, fromDate: '20260901', toDate: '20260930' });
  });

  it('발행·취소·매핑 경로는 이 컨트롤러에 없다 → 404', async () => {
    for (const p of ['/issue', '/cancel', '/map', '/link-execute']) {
      await request(app.getHttpServer())
        .post(`${BASE}${p}`)
        .set('Cookie', outsrcCookie())
        .send({})
        .expect(404);
    }
  });

  it('사내 로그인 + slug → 통과하고, 컨텍스트가 그 화면으로 잡힌다', async () => {
    await request(app.getHttpServer())
      .get(`${BASE}/virt-procs?virtOrderSeq=1&slug=dongyeon-shot`)
      .set('Cookie', loginCookie())
      .expect(200);
    const [ctx] = service.fetchVirtProcs.mock.calls[0];
    expect(ctx).toMatchObject({
      slug: 'dongyeon-shot',
      vendorKey: 'dongyeon',
      procLocSeq: 103,
      zones: [103],
      isVendor: false, // 사내 입력분 — 업체 귀속을 남기지 않는다
    });
  });

  it('🔴 외주 세션이 다른 slug 를 보내도 세션이 이긴다 — 업체를 주장할 수 없다', async () => {
    await request(app.getHttpServer())
      .get(`${BASE}/virt-procs?virtOrderSeq=1&slug=dongyeon-shot`)
      .set('Cookie', outsrcCookie())
      .expect(200);
    const [ctx] = service.fetchVirtProcs.mock.calls[0];
    expect(ctx).toMatchObject({
      slug: 'sunghyun-jegwan', // 세션 값
      vendorKey: 'sunghyun',
      procLocSeq: 97,
      zones: [97],
      isVendor: true,
    });
  });

  it('🔴 등재되지 않은 slug 는 401 — 임의 값으로 화면을 만들 수 없다', async () => {
    // 파라미터 데코레이터가 DTO 검증보다 먼저 걸려 400 이 아니라 401 이 난다.
    // 거부라는 결과는 같고, 인증 계층에서 막히는 쪽이 더 안전하다.
    await request(app.getHttpServer())
      .get(`${BASE}/virt-procs?virtOrderSeq=1&slug=unknown-zone`)
      .set('Cookie', loginCookie())
      .expect(401);
    expect(service.fetchVirtProcs).not.toHaveBeenCalled();
  });

  it('🔴 현황 경로에 구역을 지정할 수 없다 → 400 — 구역 집합은 서버 상수다', async () => {
    await request(app.getHttpServer())
      .get(`${BASE}/status-procs?procLocSeq=97`)
      .set('Cookie', outsrcCookie())
      .expect(400);
    expect(service.fetchStatus).not.toHaveBeenCalled();
  });

  it('템플릿·기종 조회 경로도 없다 → 404 (발행은 사내 관리자가 한다)', async () => {
    for (const p of ['/templates', '/template-procs', '/models', '/map-candidates']) {
      await request(app.getHttpServer())
        .get(`${BASE}${p}`)
        .set('Cookie', outsrcCookie())
        .expect(404);
    }
  });

  describe('쓰기 경로 입력 표면', () => {
    const START = {
      action: 'start',
      virtOrderSeq: 1,
      procTypeSeq: 325,
      procSeq: 5001,
    };

    it('쿠키 없음 → 401, 서비스 미도달', async () => {
      await request(app.getHttpServer())
        .post(`${BASE}/work-save`)
        .send(START)
        .expect(401);
      expect(service.workSave).not.toHaveBeenCalled();
    });

    it('kiosk 세션 → 401', async () => {
      await request(app.getHttpServer())
        .post(`${BASE}/work-save`)
        .set('Cookie', kioskCookie())
        .send(START)
        .expect(401);
      expect(service.workSave).not.toHaveBeenCalled();
    });

    it('외주 세션 → 통과하고 userSeq 는 세션에서 온다', async () => {
      await request(app.getHttpServer())
        .post(`${BASE}/work-save`)
        .set('Cookie', outsrcCookie())
        .send(START)
        .expect(201);
      const [ctx, dto, userSeq] = service.workSave.mock.calls[0];
      expect(ctx.procLocSeq).toBe(97);
      expect(userSeq).toBe(LOGIN.userSeq);
      expect(dto).not.toHaveProperty('userSeq');
    });

    it('🔴 empSeqs 를 보내면 400 — 서버가 슬롯을 배정한다', async () => {
      // 두면 외주가 실제 사원 번호를 보내 사내 직원을 작업중으로 묶을 수 있다.
      await request(app.getHttpServer())
        .post(`${BASE}/work-save`)
        .set('Cookie', outsrcCookie())
        .send({ ...START, empSeqs: [603] })
        .expect(400);
      expect(service.workSave).not.toHaveBeenCalled();
    });

    it('🔴 userSeq 를 보내면 400 — 감사 기록 위조 차단', async () => {
      await request(app.getHttpServer())
        .post(`${BASE}/work-save`)
        .set('Cookie', outsrcCookie())
        .send({ ...START, userSeq: 1 })
        .expect(400);
      expect(service.workSave).not.toHaveBeenCalled();
    });

    it("🔴 worker-save 의 action='time' → 400, 서비스 미도달", async () => {
      // 경로째로 막으면 수량 수정까지 죽고, 경로째로 열면 시간 수정이 열린다.
      // 갈리는 지점이 body 의 action 이므로 DTO 에서 거른다.
      await request(app.getHttpServer())
        .post(`${BASE}/worker-save`)
        .set('Cookie', outsrcCookie())
        .send({
          action: 'time',
          virtWorkSeq: 1,
          workSerl: 1,
          empSeq: 9900101,
          empSerl: 1,
        })
        .expect(400);
      expect(service.workerSave).not.toHaveBeenCalled();
    });

    it("worker-save 의 action='qty' → 통과", async () => {
      await request(app.getHttpServer())
        .post(`${BASE}/worker-save`)
        .set('Cookie', outsrcCookie())
        .send({
          action: 'qty',
          virtWorkSeq: 1,
          workSerl: 1,
          empSeq: 9900101,
          empSerl: 1,
          actualQty: 3,
        })
        .expect(201);
      expect(service.workerSave).toHaveBeenCalled();
    });

    it('완료여부 입력 — 외주 세션이면 통과하고 userSeq 는 세션에서 온다', async () => {
      await request(app.getHttpServer())
        .post(`${BASE}/complete`)
        .set('Cookie', outsrcCookie())
        .send({ virtOrderSeq: 1, done: true })
        .expect(201);
      const [ctx, dto, userSeq] = service.setComplete.mock.calls[0];
      expect(ctx.procLocSeq).toBe(97);
      expect(dto).toMatchObject({ virtOrderSeq: 1, done: true });
      expect(userSeq).toBe(LOGIN.userSeq);
    });

    it('완료여부 — 무쿠키 401 · kiosk 401', async () => {
      await request(app.getHttpServer())
        .post(`${BASE}/complete`)
        .send({ virtOrderSeq: 1, done: true })
        .expect(401);
      await request(app.getHttpServer())
        .post(`${BASE}/complete`)
        .set('Cookie', kioskCookie())
        .send({ virtOrderSeq: 1, done: true })
        .expect(401);
      expect(service.setComplete).not.toHaveBeenCalled();
    });

    it('🔴 완료여부에 userSeq 를 주입하면 400', async () => {
      await request(app.getHttpServer())
        .post(`${BASE}/complete`)
        .set('Cookie', outsrcCookie())
        .send({ virtOrderSeq: 1, done: true, userSeq: 1 })
        .expect(400);
      expect(service.setComplete).not.toHaveBeenCalled();
    });

    it('🔴 시간 필드를 보내면 400 — 서버 관측 시각이 유일한 위조 불가 축이다', async () => {
      await request(app.getHttpServer())
        .post(`${BASE}/worker-save`)
        .set('Cookie', outsrcCookie())
        .send({
          action: 'qty',
          virtWorkSeq: 1,
          workSerl: 1,
          empSeq: 9900101,
          empSerl: 1,
          workingHourFr: '0800',
          workingHourTo: '1700',
        })
        .expect(400);
      expect(service.workerSave).not.toHaveBeenCalled();
    });
  });
});
