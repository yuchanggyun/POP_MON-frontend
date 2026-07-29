// 총괄 9회차(R-26 확대 봉쇄) — apply 무인증 쓰기 1경로(9회차 **신규 발견**)의 회귀 장치.
// 파일명이 `.auth.spec.ts`인 이유: jest `testPathIgnorePatterns`가 `.int.spec.ts`를 제외해
// 기본 `npx jest` 회귀에 안 잡힌다(R-23).
import { Test } from '@nestjs/testing';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createHmac } from 'crypto';
import { ApplyController } from './apply.controller';
import { ApplyService } from './apply.service';

const SECRET = 'test-secret-auth-apply';
const BASE = '/api/pop/meta/apply';
const GATE = 'POP_META_APPLY_WRITE_ENABLED';

function cookie(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  );
  const sig = createHmac('sha256', SECRET).update(body).digest('base64url');
  return `pop_sess=${body}.${sig}`;
}
const validCookie = () =>
  cookie({ userSeq: 603, userName: 'T10', userType: null, empSeq: 0 });

describe('apply 쓰기 인증 (PopSessionGuard) + 쓰기 게이트', () => {
  const OLD_SECRET = process.env.POPNEW_SESSION_SECRET;
  const OLD_GATE = process.env[GATE];
  let app: INestApplication;
  const service = {
    targets: jest.fn().mockResolvedValue([]),
    preview: jest.fn().mockResolvedValue({ steps: [] }),
    execute: jest.fn().mockResolvedValue({ applySeq: 1, steps: [] }),
  };

  beforeAll(async () => {
    process.env.POPNEW_SESSION_SECRET = SECRET;
    delete process.env[GATE];
    const mod = await Test.createTestingModule({
      controllers: [ApplyController],
      providers: [{ provide: ApplyService, useValue: service }],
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

  it('POST /execute — 쿠키 없음 → 401 (403 아님), 서비스 미도달', async () => {
    await request(app.getHttpServer())
      .post(`${BASE}/execute`)
      .send({})
      .expect(401);
    expect(service.execute).not.toHaveBeenCalled();
  });

  it('POST /execute — 유효 세션이어도 게이트 OFF면 403, 서비스 미도달', async () => {
    await request(app.getHttpServer())
      .post(`${BASE}/execute`)
      .set('Cookie', validCookie())
      .send({ prodPlanSeq: 1, popProcSeq: 1, toTemplateSeq: 1 })
      .expect(403);
    expect(service.execute).not.toHaveBeenCalled();
  });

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
      .post(`${BASE}/execute`)
      .set('Cookie', `pop_sess=${body}.${badSig}`)
      .send({ prodPlanSeq: 1 })
      .expect(401);
    expect(service.execute).not.toHaveBeenCalled();
  });

  // ★ 반대 방향 회귀: 가드를 클래스 레벨로 올리면 재적용 화면이 대상 목록조차 못 띄운다.
  //   preview는 무쓰기 진단이므로 무인증을 유지한다.
  it('GET /targets·/preview는 무인증 유지 → 200', async () => {
    await request(app.getHttpServer()).get(`${BASE}/targets`).expect(200);
    await request(app.getHttpServer())
      .get(`${BASE}/preview?prodPlanSeq=1&popProcSeq=1&toTemplateSeq=1`)
      .expect(200);
  });
});
