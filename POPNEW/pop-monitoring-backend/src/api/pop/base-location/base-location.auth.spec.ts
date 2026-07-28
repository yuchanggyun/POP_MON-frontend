// 총괄 8회차 — 무인증 쓰기 봉쇄의 **회귀 장치**.
//
// 이 파일의 존재 이유: 가드는 데코레이터 한 줄이라 리팩터링 중 조용히 사라질 수 있다.
// 사라지면 이 스위트가 깨져야 한다 — 그것이 조치의 영속성을 보장하는 유일한 장치다.
//
// 왜 `.int.spec.ts`가 아니라 `.auth.spec.ts`인가:
//   package.json jest의 `testPathIgnorePatterns: ["\\.int\\.spec\\.ts$"]` 때문에
//   `.int.spec.ts`는 기본 `npx jest`에서 **제외**된다(114 스위트 기준선에 안 잡힘).
//   가드 회귀는 기본 실행에서 반드시 잡혀야 하므로 이름을 분리했다.
//
// 서비스는 mock — DB 무접촉이다. 가드가 컨트롤러 진입 자체를 막는지만 본다.
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createHmac } from 'crypto';
import { BaseLocationController } from './base-location.controller';
import { BaseLocationService } from './base-location.service';

const SECRET = 'test-secret-auth-base-location';
const BASE = '/api/pop/base/location';

function cookie(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  );
  const sig = createHmac('sha256', SECRET).update(body).digest('base64url');
  return `pop_sess=${body}.${sig}`;
}

describe('base-location 쓰기 인증 (PopSessionGuard)', () => {
  const OLD_SECRET = process.env.POPNEW_SESSION_SECRET;
  let app: INestApplication;
  const service = {
    list: jest.fn().mockResolvedValue([]),
    bizUnits: jest.fn().mockResolvedValue([]),
    save: jest.fn().mockResolvedValue({ ok: true, rows: [] }),
  };

  beforeAll(async () => {
    process.env.POPNEW_SESSION_SECRET = SECRET;
    const mod = await Test.createTestingModule({
      controllers: [BaseLocationController],
      providers: [{ provide: BaseLocationService, useValue: service }],
    }).compile();
    app = mod.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    process.env.POPNEW_SESSION_SECRET = OLD_SECRET;
  });

  beforeEach(() => jest.clearAllMocks());

  // ★ 총괄 실증 재현: 쿠키·헤더 없는 `POST .../save {}`가 400(DTO 검증)까지 가면 안 된다.
  //   방어 순서는 인증(401) → 게이트(403) → payload(400)이다.
  it('쿠키 없음 → 401, 서비스 미도달 (총괄 실측 400 재현 차단)', async () => {
    await request(app.getHttpServer()).post(`${BASE}/save`).send({}).expect(401);
    expect(service.save).not.toHaveBeenCalled();
  });

  it('유효 payload여도 인증이 먼저다 → 401', async () => {
    await request(app.getHttpServer())
      .post(`${BASE}/save`)
      .send({ rows: [{ WorkingTag: 'A', ProcLocName: 'ZZ_인증테스트' }] })
      .expect(401);
    expect(service.save).not.toHaveBeenCalled();
  });

  // 2-파트·32바이트 서명이어야 verifyPopSession의 형식 검사를 지나 HMAC 비교까지 도달한다
  // (3-파트 토큰은 parts.length에서 조기 탈락해 서명 경로를 검증하지 못한다 — QA R03-1 교훈).
  it('서명 위조 2-파트 토큰 → 401 (HMAC 검증 경로 도달)', async () => {
    const body = Buffer.from(
      JSON.stringify({ userSeq: 999, userName: 'x', userType: null, empSeq: 0 }),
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

  // ★ 반대 방향 회귀: 가드를 클래스 전체(@UseGuards on class)로 올리면 여기서 401이 나 깨진다.
  //   조회는 무인증이 기존 화면 규약이고, 막히면 POP 웹 화면이 즉시 죽는다.
  it('GET /list·/biz-units는 무인증 유지 → 200 (조회에 가드 금지)', async () => {
    await request(app.getHttpServer()).get(`${BASE}/list`).expect(200);
    await request(app.getHttpServer()).get(`${BASE}/biz-units`).expect(200);
  });
});
