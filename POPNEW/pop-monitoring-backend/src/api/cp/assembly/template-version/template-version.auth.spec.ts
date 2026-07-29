// 총괄 9회차(R-26 확대 봉쇄) — template-version 무인증 쓰기 2경로의 회귀 장치.
// 파일명이 `.auth.spec.ts`인 이유: jest `testPathIgnorePatterns`가 `.int.spec.ts`를 제외해
// 기본 `npx jest` 회귀에 안 잡힌다(R-23).
//
// 기전 단언: 쿠키 없는 쓰기가 **401**이다. 가드를 지우면 게이트가 403을 돌려주므로 즉시 깨진다.
import { Test } from '@nestjs/testing';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createHmac } from 'crypto';
import { TemplateVersionController } from './template-version.controller';
import { TemplateVersionService } from './template-version.service';

const SECRET = 'test-secret-auth-template-version';
const BASE = '/api/cp/assembly/template-version';
const GATE = 'CP_TEMPLATE_VERSION_WRITE_ENABLED';

function cookie(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  );
  const sig = createHmac('sha256', SECRET).update(body).digest('base64url');
  return `pop_sess=${body}.${sig}`;
}
const validCookie = () =>
  cookie({ userSeq: 603, userName: 'T10', userType: null, empSeq: 0 });

describe('template-version 쓰기 인증 (PopSessionGuard) + 쓰기 게이트', () => {
  const OLD_SECRET = process.env.POPNEW_SESSION_SECRET;
  const OLD_GATE = process.env[GATE];
  let app: INestApplication;
  const service = {
    getVersions: jest.fn().mockResolvedValue([]),
    getTemplateItems: jest.fn().mockResolvedValue([]),
    getActiveVersionNo: jest.fn().mockResolvedValue(1),
    compareVersions: jest
      .fn()
      .mockResolvedValue({ added: [], removed: [], modified: [] }),
    createVersion: jest
      .fn()
      .mockResolvedValue({ success: true, newVersionNo: 2, message: 'ok' }),
    activateVersion: jest
      .fn()
      .mockResolvedValue({ success: true, message: 'ok' }),
  };

  beforeAll(async () => {
    process.env.POPNEW_SESSION_SECRET = SECRET;
    delete process.env[GATE];
    const mod = await Test.createTestingModule({
      controllers: [TemplateVersionController],
      providers: [{ provide: TemplateVersionService, useValue: service }],
    }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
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

  const WRITES: [name: string, path: string][] = [
    ['POST /:templateSeq/versions', `${BASE}/1/versions`],
    [
      'POST /:templateSeq/versions/:versionNo/activate',
      `${BASE}/1/versions/2/activate`,
    ],
  ];

  it.each(WRITES)(
    '%s — 쿠키 없음 → 401 (403 아님), 서비스 미도달',
    async (_n, path) => {
      await request(app.getHttpServer()).post(path).send({}).expect(401);
      expect(service.createVersion).not.toHaveBeenCalled();
      expect(service.activateVersion).not.toHaveBeenCalled();
    },
  );

  it.each(WRITES)(
    '%s — 유효 세션이어도 게이트 OFF면 403, 서비스 미도달',
    async (_n, path) => {
      await request(app.getHttpServer())
        .post(path)
        .set('Cookie', validCookie())
        .send({})
        .expect(403);
      expect(service.createVersion).not.toHaveBeenCalled();
      expect(service.activateVersion).not.toHaveBeenCalled();
    },
  );

  // 2-파트·32바이트 서명이어야 verifyPopSession 형식검사를 지나 HMAC 비교까지 도달한다.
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
      .post(`${BASE}/1/versions`)
      .set('Cookie', `pop_sess=${body}.${badSig}`)
      .send({ createUserSeq: 1 })
      .expect(401);
    expect(service.createVersion).not.toHaveBeenCalled();
  });

  // ★ 반대 방향 회귀: 가드를 클래스 레벨로 올리면 조회 4개가 401로 죽는다.
  it('GET 4종(versions·items·active-version·compare)은 무인증 유지 → 200', async () => {
    await request(app.getHttpServer()).get(`${BASE}/1/versions`).expect(200);
    await request(app.getHttpServer()).get(`${BASE}/1/items`).expect(200);
    await request(app.getHttpServer())
      .get(`${BASE}/1/active-version`)
      .expect(200);
    await request(app.getHttpServer())
      .get(`${BASE}/1/compare?fromVersion=1&toVersion=2`)
      .expect(200);
  });
});
