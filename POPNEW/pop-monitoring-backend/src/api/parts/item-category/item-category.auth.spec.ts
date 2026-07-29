// 총괄 9회차(R-26 확대 봉쇄) — item-category 무인증 쓰기 5경로의 **회귀 장치**.
//
// 왜 `.int.spec.ts`가 아니라 `.auth.spec.ts`인가:
//   package.json jest의 `testPathIgnorePatterns: ["\\.int\\.spec\\.ts$"]` 때문에
//   `.int.spec.ts`는 기본 `npx jest`에서 **제외**된다(R-23). 가드 회귀는 기본 실행에서
//   반드시 잡혀야 하므로 이름을 분리했다.
//
// 이 스위트가 세는 것(§5-B: 증상이 아니라 기전):
//   ① 쿠키 없는 쓰기가 **401**이다 — 403(게이트)도 400(DTO)도 아니다. 가드를 지우면
//      게이트가 403을 돌려주므로 이 단언이 즉시 깨진다 = 변이 검출력이 여기서 나온다.
//   ② 조회 2개(@Get)는 무인증 200 — 가드를 클래스 레벨로 올리는 과잉차단을 잡는다.
//   ③ LogUserSeq는 세션에서만 온다 — 본문 userSeq를 심어도 서비스에 세션값이 간다(S-11).
//
// 서비스는 mock — DB 무접촉이다. 전역 ValidationPipe를 실제로 붙여 운영과 같은
// 방어 순서(인증 401 → 게이트 403 → payload 400)를 그대로 재현한다.
import { Test } from '@nestjs/testing';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createHmac } from 'crypto';
import { ItemCategoryController } from './item-category.controller';
import { ItemCategoryService } from './item-category.service';

const SECRET = 'test-secret-auth-item-category';
const BASE = '/api/parts';
const GATE = 'PARTS_CATEGORY_WRITE_ENABLED';
const SESSION_USER_SEQ = 603;

function cookie(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  );
  const sig = createHmac('sha256', SECRET).update(body).digest('base64url');
  return `pop_sess=${body}.${sig}`;
}
const validCookie = () =>
  cookie({
    userSeq: SESSION_USER_SEQ,
    userName: 'T10',
    userType: null,
    empSeq: 0,
  });

describe('item-category 쓰기 인증 (PopSessionGuard) + 쓰기 게이트', () => {
  const OLD_SECRET = process.env.POPNEW_SESSION_SECRET;
  const OLD_GATE = process.env[GATE];
  let app: INestApplication;
  const service = {
    fetchCategories: jest.fn().mockResolvedValue([]),
    searchItems: jest
      .fn()
      .mockResolvedValue({ rows: [], total: 0, page: 1, pageSize: 50 }),
    createCategory: jest.fn().mockResolvedValue({ categorySeq: 1 }),
    updateCategory: jest.fn().mockResolvedValue({ categorySeq: 1 }),
    deleteCategory: jest.fn().mockResolvedValue({ categorySeq: 1 }),
    assignItems: jest.fn().mockResolvedValue({ assigned: 0, cleared: 0 }),
    bulk: jest
      .fn()
      .mockResolvedValue({ validCount: 0, errors: [], applied: 0 }),
  };

  beforeAll(async () => {
    process.env.POPNEW_SESSION_SECRET = SECRET;
    delete process.env[GATE]; // 기본 OFF 재현(.env에 넣지 않는다)
    const mod = await Test.createTestingModule({
      controllers: [ItemCategoryController],
      providers: [{ provide: ItemCategoryService, useValue: service }],
    }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true })); // main.ts와 동일
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    process.env.POPNEW_SESSION_SECRET = OLD_SECRET;
    if (OLD_GATE === undefined) delete process.env[GATE];
    else process.env[GATE] = OLD_GATE;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env[GATE];
  });

  // ★ 총괄 런타임 실증 재현 차단: 쿠키·헤더 없는 `{}` 쓰기가 **400(DTO)까지 가면 안 된다.**
  //   (총괄 실측 2026-07-29 12:4x, 운영 172.18.100.155:3003 → 400 = DTO 도달)
  const WRITES: [name: string, send: () => request.Test][] = [
    [
      'POST /item-categories',
      () =>
        request(app.getHttpServer()).post(`${BASE}/item-categories`).send({}),
    ],
    [
      'PUT /item-categories/:seq',
      () =>
        request(app.getHttpServer()).put(`${BASE}/item-categories/1`).send({}),
    ],
    [
      'DELETE /item-categories/:seq',
      () => request(app.getHttpServer()).delete(`${BASE}/item-categories/1`),
    ],
    [
      'PUT /item-category-items',
      () =>
        request(app.getHttpServer())
          .put(`${BASE}/item-category-items`)
          .send({}),
    ],
    [
      'POST /item-category-items/bulk',
      () =>
        request(app.getHttpServer())
          .post(`${BASE}/item-category-items/bulk`)
          .send({}),
    ],
  ];

  it.each(WRITES)(
    '%s — 쿠키 없음 → 401 (403·400 아님), 서비스 미도달',
    async (_n, send) => {
      await send().expect(401);
      for (const fn of Object.values(service))
        expect(fn).not.toHaveBeenCalled();
    },
  );

  // 2-파트·32바이트 서명이어야 verifyPopSession의 형식 검사를 지나 HMAC 비교까지 도달한다
  // (3-파트 토큰은 parts.length에서 조기 탈락해 서명 경로를 검증하지 못한다 — QA R03-1 교훈).
  it('서명 위조 2-파트 토큰 → 401 (HMAC 검증 경로 도달)', async () => {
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
      .post(`${BASE}/item-categories`)
      .set('Cookie', `pop_sess=${body}.${badSig}`)
      .send({ categoryCode: 'ZZ' })
      .expect(401);
    expect(service.createCategory).not.toHaveBeenCalled();
  });

  it.each(WRITES)(
    '%s — 유효 세션이어도 게이트 OFF면 403, 서비스 미도달',
    async (_n, send) => {
      await send().set('Cookie', validCookie()).expect(403);
      for (const fn of Object.values(service))
        expect(fn).not.toHaveBeenCalled();
    },
  );

  // ★ 반대 방향 회귀: 가드를 클래스 전체로 올리면 여기서 401이 나 깨진다.
  //   조회 무인증은 기존 화면 규약이고, 막히면 품목카테고리 화면이 즉시 죽는다.
  it('GET /item-categories·/item-category-items는 무인증 유지 → 200', async () => {
    await request(app.getHttpServer())
      .get(`${BASE}/item-categories`)
      .expect(200);
    await request(app.getHttpServer())
      .get(`${BASE}/item-category-items`)
      .expect(200);
  });

  // ★ S-11 — 감사 귀속은 세션에서만. 본문에 userSeq를 심어도 서비스엔 세션값이 간다.
  describe('LogUserSeq 출처 = 세션 (게이트 ON 상태에서만 확인 가능)', () => {
    beforeEach(() => {
      process.env[GATE] = 'true'; // ⚠ 테스트 프로세스 한정 — .env는 건드리지 않는다
    });

    it('본문 userSeq(99999)를 무시하고 세션 userSeq(603)를 서비스로 넘긴다', async () => {
      await request(app.getHttpServer())
        .post(`${BASE}/item-categories`)
        .set('Cookie', validCookie())
        .send({ categoryCode: 'ZZ_AUTH', userSeq: 99999, LogUserSeq: 99999 })
        .expect(201);
      expect(service.createCategory).toHaveBeenCalledTimes(1);
      const [, passedUserSeq] = service.createCategory.mock.calls[0];
      expect(passedUserSeq).toBe(SESSION_USER_SEQ);
      expect(passedUserSeq).not.toBe(99999);
    });

    it('매핑 지정도 세션 userSeq를 넘긴다 (하드코딩 0 회귀 차단)', async () => {
      await request(app.getHttpServer())
        .put(`${BASE}/item-category-items`)
        .set('Cookie', validCookie())
        .send({ items: [{ itemSeq: 1, categorySeq: 2 }], userSeq: 99999 })
        .expect(200);
      const [, passedUserSeq] = service.assignItems.mock.calls[0];
      expect(passedUserSeq).toBe(SESSION_USER_SEQ);
      expect(passedUserSeq).not.toBe(0);
    });

    it('엑셀 일괄도 세션 userSeq를 넘긴다', async () => {
      await request(app.getHttpServer())
        .post(`${BASE}/item-category-items/bulk`)
        .set('Cookie', validCookie())
        .send({
          dryRun: true,
          rows: [{ itemNo: 'A', categoryCode: 'A' }],
          userSeq: 99999,
        })
        .expect(201);
      const [, passedUserSeq] = service.bulk.mock.calls[0];
      expect(passedUserSeq).toBe(SESSION_USER_SEQ);
    });
  });
});
