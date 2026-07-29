// 총괄 9회차(R-26 확대 봉쇄) B그룹 — proc-spec `/save` 인증 회귀 장치.
//
// 이 화면은 **게이트는 있었고 인증만 없었다**(총괄 런타임 실증: 쿠키 없는
// `POST /api/pop/base/proc-spec/save` → 403 = 게이트가 막았을 뿐 인증 계층 부재).
// 그래서 여기서 세는 것은 "막히느냐"가 아니라 **무엇이 먼저 막느냐**다.
// 서비스를 mock으로 통과시켜 게이트를 무력화한 상태에서 401을 요구한다 —
// 가드를 지우면 mock 서비스가 200을 돌려주므로 즉시 깨진다.
//
// 파일명이 `.auth.spec.ts`인 이유: jest `testPathIgnorePatterns`가 `.int.spec.ts`를 제외해
// 기본 `npx jest` 회귀에 안 잡힌다(R-23).
import { Test } from '@nestjs/testing';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createHmac } from 'crypto';
import { ProcSpecController } from './proc-spec.controller';
import { ProcSpecService } from './proc-spec.service';

const SECRET = 'test-secret-auth-proc-spec';
const BASE = '/api/pop/base/proc-spec';

function cookie(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  );
  const sig = createHmac('sha256', SECRET).update(body).digest('base64url');
  return `pop_sess=${body}.${sig}`;
}

describe('proc-spec 쓰기 인증 (PopSessionGuard)', () => {
  const OLD_SECRET = process.env.POPNEW_SESSION_SECRET;
  let app: INestApplication;
  const service = {
    list: jest.fn().mockResolvedValue([]),
    procTypes: jest.fn().mockResolvedValue([]),
    items: jest.fn().mockResolvedValue([]),
    lookups: jest.fn().mockResolvedValue({}),
    specDetail: jest.fn().mockResolvedValue({}),
    // 게이트(POP_META_PROCSPEC_WRITE_ENABLED)는 service 내부에 있다. mock으로 통과시켜
    // "게이트가 아니라 가드가 막는다"를 분리 검증한다.
    save: jest.fn().mockResolvedValue({ ok: true, rows: [] }),
  };

  beforeAll(async () => {
    process.env.POPNEW_SESSION_SECRET = SECRET;
    const mod = await Test.createTestingModule({
      controllers: [ProcSpecController],
      providers: [{ provide: ProcSpecService, useValue: service }],
    }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    process.env.POPNEW_SESSION_SECRET = OLD_SECRET;
  });

  beforeEach(() => jest.clearAllMocks());

  it('쿠키 없음 → 401, 서비스 미도달 (게이트를 통과시켜도 가드가 막는다)', async () => {
    await request(app.getHttpServer())
      .post(`${BASE}/save`)
      .send({})
      .expect(401);
    expect(service.save).not.toHaveBeenCalled();
  });

  it('유효 payload여도 인증이 먼저다 → 401', async () => {
    await request(app.getHttpServer())
      .post(`${BASE}/save`)
      .send({ rows: [{ WorkingTag: 'A' }] })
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
      .send({ rows: [{ WorkingTag: 'A' }] })
      .expect(401);
    expect(service.save).not.toHaveBeenCalled();
  });

  it('유효 세션 → 가드 통과, 서비스 도달', async () => {
    await request(app.getHttpServer())
      .post(`${BASE}/save`)
      .set(
        'Cookie',
        cookie({ userSeq: 603, userName: 'T10', userType: null, empSeq: 0 }),
      )
      .send({ rows: [{ WorkingTag: 'A' }] })
      .expect((res) => {
        if (![200, 201].includes(res.status))
          throw new Error(`status ${res.status}`);
      });
    expect(service.save).toHaveBeenCalledTimes(1);
  });

  // ★ 반대 방향 회귀: 가드를 클래스 레벨로 올리면 조회 5개가 401로 죽는다.
  it('GET 5종은 무인증 유지 → 200 (조회에 가드 금지)', async () => {
    for (const p of [
      '/list',
      '/proc-types',
      '/items',
      '/lookups',
      '/spec-detail',
    ]) {
      await request(app.getHttpServer()).get(`${BASE}${p}`).expect(200);
    }
  });
});
