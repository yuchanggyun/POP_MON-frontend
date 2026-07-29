// 총괄 9회차(R-26 확대 봉쇄) B그룹 — svc/warranty-period `PUT`·`DELETE` 인증 회귀 장치.
//
// 게이트는 있었고 인증만 없었다. 게이트를 **일부러 ON**으로 두고(테스트 프로세스 한정 —
// .env 무변경) 쿠키 없는 요청이 여전히 401인지 본다. 가드를 지우면 게이트가 열려 있어
// 서비스에 도달하므로 즉시 깨진다.
//
// ⚠ `GET`에는 절대 가드를 걸지 않는다 — 전사 `:3003` 생존 확인 관용구가
//   `GET /api/svc/warranty-period` → **400이면 정상**(AGENT-BOOTSTRAP §1-B)이라
//   여기에 401이 나오면 헬스체크 절차 자체가 깨진다. 아래 마지막 케이스가 그 회귀를 센다.
//
// 파일명이 `.auth.spec.ts`인 이유: jest `testPathIgnorePatterns`가 `.int.spec.ts`를 제외해
// 기본 `npx jest` 회귀에 안 잡힌다(R-23).
import { Test } from '@nestjs/testing';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createHmac } from 'crypto';
import { SvcWarrantyPeriodController } from './warranty-period.controller';
import { SvcWarrantyPeriodService } from './warranty-period.service';

const SECRET = 'test-secret-auth-svc-warranty';
const BASE = '/api/svc/warranty-period';
const GATE = 'SVC_WRITE_ENABLED_WARRANTY';

function cookie(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  );
  const sig = createHmac('sha256', SECRET).update(body).digest('base64url');
  return `pop_sess=${body}.${sig}`;
}
const validCookie = () =>
  cookie({ userSeq: 603, userName: 'T10', userType: null, empSeq: 0 });

describe('svc/warranty-period 쓰기 인증 (PopSessionGuard)', () => {
  const OLD_SECRET = process.env.POPNEW_SESSION_SECRET;
  const OLD_GATE = process.env[GATE];
  let app: INestApplication;
  const service = {
    list: jest.fn().mockResolvedValue([]),
    update: jest.fn().mockResolvedValue(undefined),
    remove: jest.fn().mockResolvedValue(undefined),
  };

  beforeAll(async () => {
    process.env.POPNEW_SESSION_SECRET = SECRET;
    const mod = await Test.createTestingModule({
      controllers: [SvcWarrantyPeriodController],
      providers: [{ provide: SvcWarrantyPeriodService, useValue: service }],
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
    process.env[GATE] = 'true'; // ⚠ 테스트 프로세스 한정. .env는 건드리지 않는다
  });

  it('PUT /:assureSeq — 게이트 ON이어도 쿠키 없으면 401, 서비스 미도달', async () => {
    await request(app.getHttpServer()).put(`${BASE}/1`).send({}).expect(401);
    expect(service.update).not.toHaveBeenCalled();
  });

  it('DELETE /:assureSeq — 게이트 ON이어도 쿠키 없으면 401, 서비스 미도달', async () => {
    await request(app.getHttpServer())
      .delete(`${BASE}/1?userSeq=603`)
      .expect(401);
    expect(service.remove).not.toHaveBeenCalled();
  });

  it('게이트 OFF + 쿠키 없음 → 403이 아니라 401 (방어 순서 고정, PUT·DELETE 둘 다)', async () => {
    delete process.env[GATE];
    await request(app.getHttpServer()).put(`${BASE}/1`).send({}).expect(401);
    await request(app.getHttpServer()).delete(`${BASE}/1`).expect(401);
    expect(service.update).not.toHaveBeenCalled();
    expect(service.remove).not.toHaveBeenCalled();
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
      .put(`${BASE}/1`)
      .set('Cookie', `pop_sess=${body}.${badSig}`)
      .send({})
      .expect(401);
    expect(service.update).not.toHaveBeenCalled();
  });

  it('유효 세션 + 게이트 ON → 가드 통과, 서비스 도달 (PUT·DELETE)', async () => {
    await request(app.getHttpServer())
      .put(`${BASE}/1`)
      .set('Cookie', validCookie())
      .send({})
      .expect((res) => {
        if (![200, 201].includes(res.status))
          throw new Error(`PUT status ${res.status}`);
      });
    await request(app.getHttpServer())
      .delete(`${BASE}/1?userSeq=603`)
      .set('Cookie', validCookie())
      .expect((res) => {
        if (![200, 201, 204].includes(res.status))
          throw new Error(`DELETE status ${res.status}`);
      });
    expect(service.update).toHaveBeenCalledTimes(1);
    expect(service.remove).toHaveBeenCalledTimes(1);
  });

  // ★ 반대 방향 회귀 + 전사 헬스체크 보호: 여기에 가드가 붙으면 `:3003` 생존 확인이 깨진다.
  it('GET(목록조회)은 무인증 유지 → 200 (전사 :3003 생존확인 관용구 보호)', async () => {
    await request(app.getHttpServer()).get(BASE).expect(200);
  });
});
