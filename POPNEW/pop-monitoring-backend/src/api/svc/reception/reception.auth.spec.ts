// 총괄 9회차(R-26 확대 봉쇄) B그룹 — svc/reception `/save` 인증 회귀 장치.
//
// 이 화면은 **게이트는 있었고 인증만 없었다**. 게이트를 켜는 순간 무인증 개방이 되므로
// 게이트보다 앞에 401을 세웠다. 그래서 이 스위트는 게이트를 **일부러 ON**으로 두고
// (테스트 프로세스 한정 — .env 무변경) 쿠키 없는 요청이 여전히 401인지 본다.
// 가드를 지우면 게이트가 열려 있어 서비스에 도달해 버리므로 즉시 깨진다.
//
// 파일명이 `.auth.spec.ts`인 이유: jest `testPathIgnorePatterns`가 `.int.spec.ts`를 제외해
// 기본 `npx jest` 회귀에 안 잡힌다(R-23).
import { Test } from '@nestjs/testing';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createHmac } from 'crypto';
import { SvcReceptionController } from './reception.controller';
import { SvcReceptionService } from './reception.service';

const SECRET = 'test-secret-auth-svc-reception';
const BASE = '/api/svc/reception';
const GATE = 'SVC_WRITE_ENABLED_RECEPTION';

function cookie(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  );
  const sig = createHmac('sha256', SECRET).update(body).digest('base64url');
  return `pop_sess=${body}.${sig}`;
}

describe('svc/reception 쓰기 인증 (PopSessionGuard)', () => {
  const OLD_SECRET = process.env.POPNEW_SESSION_SECRET;
  const OLD_GATE = process.env[GATE];
  let app: INestApplication;
  const service = {
    detail: jest.fn().mockResolvedValue({}),
    save: jest.fn().mockResolvedValue({ recvSeq: 1, recvNo: 'X' }),
  };

  beforeAll(async () => {
    process.env.POPNEW_SESSION_SECRET = SECRET;
    const mod = await Test.createTestingModule({
      controllers: [SvcReceptionController],
      providers: [{ provide: SvcReceptionService, useValue: service }],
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
    process.env[GATE] = 'true'; // ⚠ 테스트 프로세스 한정. .env는 건드리지 않는다(기본 OFF 유지)
  });

  it('게이트 ON이어도 쿠키 없으면 401, 서비스 미도달 (인증이 게이트보다 먼저)', async () => {
    await request(app.getHttpServer())
      .post(`${BASE}/save`)
      .send({})
      .expect(401);
    expect(service.save).not.toHaveBeenCalled();
  });

  it('게이트 OFF + 쿠키 없음 → 403이 아니라 401 (방어 순서 고정)', async () => {
    delete process.env[GATE];
    await request(app.getHttpServer())
      .post(`${BASE}/save`)
      .send({})
      .expect(401);
    expect(service.save).not.toHaveBeenCalled();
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
      .post(`${BASE}/save`)
      .set('Cookie', `pop_sess=${body}.${badSig}`)
      .send({ master: {} })
      .expect(401);
    expect(service.save).not.toHaveBeenCalled();
  });

  it('유효 세션 + 게이트 ON → 가드 통과, 서비스 도달', async () => {
    await request(app.getHttpServer())
      .post(`${BASE}/save`)
      .set(
        'Cookie',
        cookie({ userSeq: 603, userName: 'T10', userType: null, empSeq: 0 }),
      )
      .send({ master: {} })
      .expect((res) => {
        if (![200, 201].includes(res.status))
          throw new Error(`status ${res.status}`);
      });
    expect(service.save).toHaveBeenCalledTimes(1);
  });

  // ★ 반대 방향 회귀: 가드를 클래스 레벨로 올리면 단건조회가 401로 죽는다.
  it('GET(단건조회)은 무인증 유지 → 200', async () => {
    await request(app.getHttpServer()).get(`${BASE}?recvSeq=1`).expect(200);
  });
});
