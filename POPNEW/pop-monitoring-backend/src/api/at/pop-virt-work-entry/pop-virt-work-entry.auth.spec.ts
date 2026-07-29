// R-32 회귀 장치 — at/pop-virt-work-entry 쓰기 6경로의 인증 계층 고정.
//
// 배경(2026-07-29 18:4x 총괄 정기점검 11회차, 운영 172.18.100.155:3003 직접 프로브):
//   POST /api/at/pop-virt-work-entry/{issue,cancel,work-save,worker-save,map}
//   무쿠키·본문 `{}` → 전부 **400 BAD_REQUEST**(DTO 검증 메시지) = 인증 계층을 통과해
//   DTO까지 도달. 같은 조건의 대조군 /api/pd/base/process/save 는 401.
//   차이는 @UseGuards(PopSessionGuard) 유무 하나였다.
//   /map 은 "가상 실적을 실테이블로 이관"이라 노출 위험이 가장 컸고, 게이트
//   POP_VIRT_WORKENTRY_WRITE_ENABLED / POP_VIRT_MAPPING_WRITE_ENABLED 는 둘 다 ON이었다.
//
// 왜 정적 grep으로 안 잡혔나 (총괄 오기재 정정 5호):
//   ① 컨트롤러 단위 스캔은 파일에 @UseGuards가 1건이라도 있으면 "가드 있음"으로 세어
//      이 파일을 통째로 놓친다(/link-execute 1건 때문에 안전으로 분류됐다).
//   ② 메서드 단위 awk 스캔조차 /map 을 놓쳤다 — @ApiOperation({ ... }) 이 여러 줄이라
//      데코레이터 블록이 끊긴 것으로 오인했다.
//   → 스캐너가 아니라 **실행되는 테스트**가 계약이다. 이 파일이 그 계약이다.
//
// 파일명이 `.auth.spec.ts`(`.int` 없음)인 이유: package.json jest 의
// testPathIgnorePatterns 가 `*.int.spec.ts` 36본을 제외한다(R-23). 기본 `npx jest` 에서
// 반드시 잡혀야 하는 가드 회귀는 `.int` 없는 이름으로 둔다.
// (같은 폴더의 pop-virt-plan-link.auth.int.spec.ts 는 이 제외에 걸려 한 번도 돌지 않았다.)
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createHmac } from 'crypto';
import { PopVirtWorkEntryController } from './pop-virt-work-entry.controller';
import { PopVirtWorkEntryService } from './pop-virt-work-entry.service';

const SECRET = 'test-secret-auth-pop-virt-work-entry';
const BASE = '/api/at/pop-virt-work-entry';

const service = {
  // 쓰기 6종
  issue: jest.fn().mockResolvedValue({ ok: true, rows: [] }),
  cancel: jest.fn().mockResolvedValue({ ok: true, rows: [] }),
  workSave: jest.fn().mockResolvedValue({ ok: true, rows: [] }),
  workerSave: jest.fn().mockResolvedValue({ ok: true, rows: [] }),
  map: jest.fn().mockResolvedValue({ ok: true, rows: [] }),
  linkExecute: jest.fn().mockResolvedValue({ ok: true, rows: [] }),
  // 역방향 회귀(조회는 무인증 유지)에 쓰는 조회 9종
  fetchVirtOrders: jest.fn().mockResolvedValue([]),
  fetchVirtProcs: jest.fn().mockResolvedValue([]),
  fetchVirtWorkers: jest.fn().mockResolvedValue([]),
  fetchTemplates: jest.fn().mockResolvedValue([]),
  fetchTemplateProcs: jest.fn().mockResolvedValue([]),
  fetchModels: jest.fn().mockResolvedValue([]),
  fetchMapCandidates: jest.fn().mockResolvedValue([]),
  linkPreview: jest.fn().mockResolvedValue([]),
  itemSearch: jest.fn().mockResolvedValue([]),
};

/** 가드가 걸려야 하는 쓰기 6경로 — 컨트롤러의 @Post 전수와 1:1 대응. */
const WRITE_ROUTES: { path: string; method: keyof typeof service }[] = [
  { path: '/issue', method: 'issue' },
  { path: '/cancel', method: 'cancel' },
  { path: '/work-save', method: 'workSave' },
  { path: '/worker-save', method: 'workerSave' },
  { path: '/map', method: 'map' },
  { path: '/link-execute', method: 'linkExecute' },
];

/** 가드가 걸리면 안 되는 조회 9경로 — 클래스 레벨 승격 방지(과잉차단도 사고다, G4). */
const READ_ROUTES: { path: string; method: keyof typeof service }[] = [
  { path: '/virt-orders', method: 'fetchVirtOrders' },
  { path: '/virt-procs', method: 'fetchVirtProcs' },
  { path: '/virt-workers', method: 'fetchVirtWorkers' },
  { path: '/templates', method: 'fetchTemplates' },
  { path: '/template-procs', method: 'fetchTemplateProcs' },
  { path: '/models', method: 'fetchModels' },
  { path: '/map-candidates', method: 'fetchMapCandidates' },
  { path: '/link-preview', method: 'linkPreview' },
  { path: '/item-search', method: 'itemSearch' },
];

function cookie(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  );
  const sig = createHmac('sha256', SECRET).update(body).digest('base64url');
  return `pop_sess=${body}.${sig}`;
}

describe('at/pop-virt-work-entry 쓰기 인증 (PopSessionGuard) — R-32', () => {
  const OLD_SECRET = process.env.POPNEW_SESSION_SECRET;
  let app: INestApplication;

  beforeAll(async () => {
    // 미설정이면 verifyPopSession이 순수 Error를 던져 401이 아니라 500이 난다.
    // 워커 프로세스 안에서 파일 간에 새므로 afterAll에서 반드시 복원한다.
    process.env.POPNEW_SESSION_SECRET = SECRET;
    const mod = await Test.createTestingModule({
      controllers: [PopVirtWorkEntryController],
      providers: [{ provide: PopVirtWorkEntryService, useValue: service }],
    }).compile();
    app = mod.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    process.env.POPNEW_SESSION_SECRET = OLD_SECRET;
  });

  beforeEach(() => jest.clearAllMocks());

  describe.each(WRITE_ROUTES)('POST %s', ({ path, method }) => {
    it('쿠키 없음 → 401, 서비스 미도달', async () => {
      await request(app.getHttpServer())
        .post(`${BASE}${path}`)
        .send({})
        .expect(401);
      expect(service[method]).not.toHaveBeenCalled();
    });

    it('유효 payload여도 인증이 먼저다 → 401', async () => {
      // 방어 순서 고정: 인증(401)이 payload 검증(400)·쓰기게이트(403)보다 앞선다.
      // 운영 실측에서 이 경로들이 400을 돌려준 것이 곧 인증 계층 부재의 증거였다.
      await request(app.getHttpServer())
        .post(`${BASE}${path}`)
        .send({ virtOrderSeq: 1, prodPlanSeq: 1, popProcSeq: 1, userSeq: 603 })
        .expect(401);
      expect(service[method]).not.toHaveBeenCalled();
    });

    it('서명 위조 2-파트 토큰 → 401 (HMAC 검증 경로 도달)', async () => {
      // 3-파트 토큰은 verifyPopSession의 parts.length !== 2에서 조기 탈락해 서명 검증에
      // 도달조차 못 한다(QA R03-1 결함). 32바이트로 길이를 HMAC-SHA256과 맞춘다.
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
        .post(`${BASE}${path}`)
        .set('Cookie', `pop_sess=${body}.${badSig}`)
        .send({ virtOrderSeq: 1 })
        .expect(401);
      expect(service[method]).not.toHaveBeenCalled();
    });

    it('유효 세션 → 가드 통과, 서비스 도달 (과잉차단 아님)', async () => {
      await request(app.getHttpServer())
        .post(`${BASE}${path}`)
        .set(
          'Cookie',
          cookie({ userSeq: 603, userName: 'T10', userType: null, empSeq: 0 }),
        )
        .send({ virtOrderSeq: 1, prodPlanSeq: 1, popProcSeq: 1, userSeq: 603 })
        .expect((res) => {
          if (![200, 201].includes(res.status))
            throw new Error(`status ${res.status}`);
        });
      expect(service[method]).toHaveBeenCalledTimes(1);
    });
  });

  // 역방향 회귀(G4): 누가 @UseGuards를 클래스 레벨로 올리면 여기가 깨진다.
  // 조회 9종이 401이 되면 화면이 통째로 죽는다 — 과잉차단도 사고다.
  describe('조회 9종은 무인증 유지 (조회에 가드 금지)', () => {
    it.each(READ_ROUTES)('GET %s → 401이 아니다', async ({ path, method }) => {
      const res = await request(app.getHttpServer()).get(`${BASE}${path}`);
      expect(res.status).not.toBe(401);
      expect(service[method]).toHaveBeenCalled();
    });
  });
});
