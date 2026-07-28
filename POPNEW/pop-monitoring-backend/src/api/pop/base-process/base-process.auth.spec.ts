// 총괄 8회차 — 무인증 쓰기 봉쇄의 회귀 장치.
// 설계 근거·파일명 규칙(.auth.spec.ts인 이유)은 `pop/base-location/base-location.auth.spec.ts` 머리주석 참조.
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createHmac } from 'crypto';
import { BaseProcessController } from './base-process.controller';
import { BaseProcessService } from './base-process.service';

const SECRET = 'test-secret-auth-pop-base-process';
const BASE = '/api/pop/base/base-process';

function cookie(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  );
  const sig = createHmac('sha256', SECRET).update(body).digest('base64url');
  return `pop_sess=${body}.${sig}`;
}

describe('pop base-process 쓰기 인증 (PopSessionGuard)', () => {
  const OLD_SECRET = process.env.POPNEW_SESSION_SECRET;
  let app: INestApplication;
  const service = {
    list: jest.fn().mockResolvedValue([]),
    detail: jest.fn().mockResolvedValue([]),
    lookups: jest.fn().mockResolvedValue({ locations: [], procTypes: [] }),
    save: jest
      .fn()
      .mockResolvedValue({ ok: true, master: null, detail: null }),
  };

  beforeAll(async () => {
    process.env.POPNEW_SESSION_SECRET = SECRET;
    const mod = await Test.createTestingModule({
      controllers: [BaseProcessController],
      providers: [{ provide: BaseProcessService, useValue: service }],
    }).compile();
    app = mod.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    process.env.POPNEW_SESSION_SECRET = OLD_SECRET;
  });

  beforeEach(() => jest.clearAllMocks());

  it('쿠키 없음 → 401, 서비스 미도달', async () => {
    await request(app.getHttpServer()).post(`${BASE}/save`).send({}).expect(401);
    expect(service.save).not.toHaveBeenCalled();
  });

  it('유효 payload여도 인증이 먼저다 → 401', async () => {
    await request(app.getHttpServer())
      .post(`${BASE}/save`)
      .send({ master: [{ WorkingTag: 'A', ProcName: 'ZZ_인증테스트' }] })
      .expect(401);
    expect(service.save).not.toHaveBeenCalled();
  });

  it('서명 위조 2-파트 토큰 → 401 (HMAC 검증 경로 도달)', async () => {
    const body = Buffer.from(
      JSON.stringify({ userSeq: 999, userName: 'x', userType: null, empSeq: 0 }),
      'utf8',
    ).toString('base64url');
    const badSig = Buffer.alloc(32, 7).toString('base64url');
    await request(app.getHttpServer())
      .post(`${BASE}/save`)
      .set('Cookie', `pop_sess=${body}.${badSig}`)
      .send({ master: [{ WorkingTag: 'A' }] })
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
      .send({ master: [{ WorkingTag: 'A' }] })
      .expect((res) => {
        if (![200, 201].includes(res.status))
          throw new Error(`status ${res.status}`);
      });
    expect(service.save).toHaveBeenCalledTimes(1);
  });

  it('GET /list·/detail·/lookups는 무인증 유지 → 200 (조회에 가드 금지)', async () => {
    await request(app.getHttpServer()).get(`${BASE}/list`).expect(200);
    await request(app.getHttpServer()).get(`${BASE}/detail`).expect(200);
    await request(app.getHttpServer()).get(`${BASE}/lookups`).expect(200);
  });
});
