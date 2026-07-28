// 총괄 8회차 후속 — 무인증 쓰기 봉쇄의 회귀 장치.
// 설계 근거·파일명 규칙(.auth.spec.ts인 이유)은 `pop/base-location/base-location.auth.spec.ts` 머리주석 참조.
// (요약: package.json jest의 testPathIgnorePatterns가 `*.int.spec.ts`를 제외하므로,
//  기본 `npx jest`에서 반드시 잡혀야 하는 가드 회귀는 `.int`가 없는 이름으로 둔다.)
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createHmac } from 'crypto';
import { ProcTemplatePlanController } from './proc-template-plan.controller';
import { ProcTemplatePlanService } from './proc-template-plan.service';

const SECRET = 'test-secret-auth-proc-template-plan';
const BASE = '/api/pop/base/proc-template-plan';

function cookie(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  );
  const sig = createHmac('sha256', SECRET).update(body).digest('base64url');
  return `pop_sess=${body}.${sig}`;
}

describe('proc-template-plan 쓰기 인증 (PopSessionGuard)', () => {
  const OLD_SECRET = process.env.POPNEW_SESSION_SECRET;
  let app: INestApplication;
  const service = {
    candidates: jest.fn().mockResolvedValue([]),
    schedule: jest.fn().mockResolvedValue([]),
    actual: jest.fn().mockResolvedValue([]),
    lookups: jest.fn().mockResolvedValue({
      templates: [],
      procLocs: [],
      factUnits: [],
      models: [],
      itemClasses: [],
    }),
    save: jest.fn().mockResolvedValue({ ok: true, result: null }),
  };

  beforeAll(async () => {
    // 미설정이면 verifyPopSession이 순수 Error를 던져 401이 아니라 500이 난다. 워커 프로세스
    // 안에서 파일 간에 새므로 afterAll에서 반드시 복원한다(pop-session.util.spec.ts 선례).
    process.env.POPNEW_SESSION_SECRET = SECRET;
    const mod = await Test.createTestingModule({
      controllers: [ProcTemplatePlanController],
      providers: [{ provide: ProcTemplatePlanService, useValue: service }],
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
      .send({ rows: [{ TemplateSeq: 1, PopProcSeq: 1, PlanQty: 1 }] })
      .expect(401);
    expect(service.save).not.toHaveBeenCalled();
  });

  it('서명 위조 2-파트 토큰 → 401 (HMAC 검증 경로 도달)', async () => {
    // 3-파트 토큰은 verifyPopSession의 parts.length !== 2에서 조기 탈락해 서명 검증에
    // 도달조차 못 한다(QA R03-1 결함). 32바이트로 길이를 HMAC-SHA256과 맞춰 timingSafeEqual까지 민다.
    const body = Buffer.from(
      JSON.stringify({ userSeq: 999, userName: 'x', userType: null, empSeq: 0 }),
      'utf8',
    ).toString('base64url');
    const badSig = Buffer.alloc(32, 7).toString('base64url');
    await request(app.getHttpServer())
      .post(`${BASE}/save`)
      .set('Cookie', `pop_sess=${body}.${badSig}`)
      .send({ rows: [{ TemplateSeq: 1 }] })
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
      .send({ rows: [{ TemplateSeq: 1 }] })
      .expect((res) => {
        if (![200, 201].includes(res.status))
          throw new Error(`status ${res.status}`);
      });
    expect(service.save).toHaveBeenCalledTimes(1);
  });

  it('GET /candidates·/schedule·/actual·/lookups는 무인증 유지 → 200 (조회에 가드 금지)', async () => {
    // 역방향 회귀: 누가 @UseGuards를 클래스 레벨로 올리면 여기가 깨진다.
    await request(app.getHttpServer()).get(`${BASE}/candidates`).expect(200);
    await request(app.getHttpServer()).get(`${BASE}/schedule`).expect(200);
    await request(app.getHttpServer()).get(`${BASE}/actual`).expect(200);
    await request(app.getHttpServer()).get(`${BASE}/lookups`).expect(200);
  });
});
