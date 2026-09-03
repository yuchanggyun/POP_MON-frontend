// 총괄 9회차(R-26 확대 봉쇄) — studio 무인증 쓰기 2경로(9회차 **신규 발견**)의 회귀 장치.
// 파일명이 `.auth.spec.ts`인 이유: jest `testPathIgnorePatterns`가 `.int.spec.ts`를 제외해
// 기본 `npx jest` 회귀에 안 잡힌다(R-23).
import { Test } from '@nestjs/testing';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createHmac } from 'crypto';
import { StudioController } from './studio.controller';
import { StudioService } from './studio.service';

const SECRET = 'test-secret-auth-studio';
const BASE = '/api/pop/meta/studio';
const GATE = 'POP_META_STUDIO_WRITE_ENABLED';

function cookie(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  );
  const sig = createHmac('sha256', SECRET).update(body).digest('base64url');
  return `pop_sess=${body}.${sig}`;
}
const validCookie = () =>
  cookie({ userSeq: 603, userName: 'T10', userType: null, empSeq: 0 });

describe('studio 쓰기 인증 (PopSessionGuard) + 쓰기 게이트', () => {
  const OLD_SECRET = process.env.POPNEW_SESSION_SECRET;
  const OLD_GATE = process.env[GATE];
  let app: INestApplication;
  const service = {
    templates: jest.fn().mockResolvedValue([]),
    detail: jest.fn().mockResolvedValue({ items: [], violations: [] }),
    revise: jest.fn().mockResolvedValue({ newTemplateSeq: 2, version: 2 }),
    clone: jest.fn().mockResolvedValue({ newTemplateSeq: 3, version: 1 }),
    activate: jest.fn().mockResolvedValue({ activated: true }),
  };

  beforeAll(async () => {
    process.env.POPNEW_SESSION_SECRET = SECRET;
    delete process.env[GATE];
    const mod = await Test.createTestingModule({
      controllers: [StudioController],
      providers: [{ provide: StudioService, useValue: service }],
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
    ['POST /templates/:seq/revise', `${BASE}/templates/1/revise`],
    ['POST /templates/:seq/activate', `${BASE}/templates/1/activate`],
    ['POST /templates/:seq/clone', `${BASE}/templates/1/clone`],
  ];

  it.each(WRITES)(
    '%s — 쿠키 없음 → 401 (403 아님), 서비스 미도달',
    async (_n, path) => {
      await request(app.getHttpServer()).post(path).send({}).expect(401);
      expect(service.revise).not.toHaveBeenCalled();
      expect(service.activate).not.toHaveBeenCalled();
      expect(service.clone).not.toHaveBeenCalled();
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
      expect(service.revise).not.toHaveBeenCalled();
      expect(service.activate).not.toHaveBeenCalled();
      expect(service.clone).not.toHaveBeenCalled();
    },
  );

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
      .post(`${BASE}/templates/1/revise`)
      .set('Cookie', `pop_sess=${body}.${badSig}`)
      .send({ note: 'x', predecessorAction: 'keep' })
      .expect(401);
    expect(service.revise).not.toHaveBeenCalled();
  });

  // ★ 반대 방향 회귀: 가드를 클래스 레벨로 올리면 스튜디오 화면이 통째로 빈다.
  it('GET /templates·/templates/:seq/detail은 무인증 유지 → 200', async () => {
    await request(app.getHttpServer()).get(`${BASE}/templates`).expect(200);
    await request(app.getHttpServer())
      .get(`${BASE}/templates/1/detail`)
      .expect(200);
  });
});
