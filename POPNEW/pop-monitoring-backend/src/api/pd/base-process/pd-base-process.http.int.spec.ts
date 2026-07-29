// HTTP 표면 검증: /api/pd/base/process/* 가 실제로 라우팅·응답하는지 (조회 전용, 쓰기 없음).
//
// 왜 모듈만 띄우나: 현재 워킹트리의 다른 미완 파일(src/api/pop/mm-out-req-item)이 TS 오류라
// `nest build`/`nest start`가 막혀 있다. 내 모듈의 HTTP 계약은 그것과 무관하게 검증돼야 하므로
// PdBaseProcessModule만 마운트해 supertest로 때린다.
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import request from 'supertest';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { MetaCrudExecutor } from '../../pop/meta-crud/meta-crud.executor';
import { PdBaseProcessController } from './pd-base-process.controller';
import { PdBaseProcessRepository } from './pd-base-process.repository';
import { PdBaseProcessService } from './pd-base-process.service';

jest.setTimeout(60000);

const createStubLogger = (): PinoLogger =>
  ({
    setContext: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  }) as unknown as PinoLogger;

describe('pd base-process HTTP (int, read-only)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      controllers: [PdBaseProcessController],
      providers: [
        MssqlService,
        MetaCrudExecutor,
        PdBaseProcessRepository,
        PdBaseProcessService,
        { provide: PinoLogger, useValue: createStubLogger() },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/pd/base/process/list → 200, 행 반환', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/pd/base/process/list?withDeletable=0')
      .expect(200);

    const body = res.body as Record<string, unknown>[];
    expect(Array.isArray(body)).toBe(true);
    expect(body.length).toBeGreaterThan(0);
    expect(body[0]).toHaveProperty('ProcSeq');
    expect(body[0]).toHaveProperty('ProcName');
    expect(body[0]).toHaveProperty('IsDeletable');
  });

  it('GET .../list?withDeletable=1 → IsDeletable가 true/false 양쪽 존재', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/pd/base/process/list')
      .expect(200);

    const body = res.body as { IsDeletable: boolean }[];
    const yes = body.filter((r) => r.IsDeletable === true).length;
    const no = body.filter((r) => r.IsDeletable === false).length;
    expect(yes).toBeGreaterThan(0);
    expect(no).toBeGreaterThan(0);
    expect(yes + no).toBe(body.length);
  });

  it('GET .../list?procName= 접두검색이 결과를 좁힌다', async () => {
    const all = await request(app.getHttpServer())
      .get('/api/pd/base/process/list?withDeletable=0')
      .expect(200);
    const first = (all.body as { ProcName: string }[])[0].ProcName;
    const prefix = first.slice(0, 1);

    const narrowed = await request(app.getHttpServer())
      .get(
        `/api/pd/base/process/list?withDeletable=0&procName=${encodeURIComponent(prefix)}`,
      )
      .expect(200);

    const rows = narrowed.body as { ProcName: string }[];
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThanOrEqual((all.body as unknown[]).length);
    rows.forEach((r) => expect(r.ProcName.startsWith(prefix)).toBe(true));
  });

  // ★ QA R02-2 반영 후 방어 순서: **인증(401) → 쓰기게이트(403) → payload 검증(400)**
  //   PopSessionGuard가 컨트롤러 진입 자체를 막으므로, 세션 없는 요청은 게이트에 닿기 전에 401이다.
  //   신원 없는 요청이 게이트 상태를 탐지할 수 없게 하는 편이 정보 노출 면에서도 낫다.
  it('POST /api/pd/base/process/save → 세션 없으면 401 (DB 미접촉)', async () => {
    await request(app.getHttpServer())
      .post('/api/pd/base/process/save')
      .send({ master: [{ WorkingTag: 'A', ProcName: 'ZZ_HTTP게이트테스트' }] })
      .expect(401);
  });

  it('POST .../save → 잘못된 payload여도 인증이 먼저다 (401)', async () => {
    await request(app.getHttpServer())
      .post('/api/pd/base/process/save')
      .send({ master: [{ WorkingTag: 'X' }] })
      .expect(401);
  });

  // ★ QA R03-1 — 이전 버전은 `forged.payload.signature`(3-파트)를 썼는데,
  //   `verifyPopSession`이 `parts.length !== 2`에서 먼저 탈락시켜 **HMAC 코드에 도달조차 못 했다.**
  //   제목만 "HMAC 검증"이고 실제로는 형식 검사만 통과시킨 셈이라, 시크릿 미설정 결함이 그린 뒤에 숨었다.
  //   → 실제 토큰 형식(body.sig, 2-파트, base64url)으로 서명 검증 경로까지 밀어넣는다.
  it('POST .../save → 서명이 틀린 2-파트 토큰은 401 (HMAC 검증 경로 도달)', async () => {
    const body = Buffer.from(
      JSON.stringify({
        userSeq: 999,
        userName: 'x',
        userType: null,
        empSeq: 0,
      }),
      'utf8',
    ).toString('base64url');
    // 길이는 HMAC-SHA256(32바이트)과 같게 맞춰 length 조기탈락을 피하고 timingSafeEqual까지 간다
    const badSig = Buffer.alloc(32, 7).toString('base64url');

    await request(app.getHttpServer())
      .post('/api/pd/base/process/save')
      .set('Cookie', `pop_sess=${body}.${badSig}`)
      .send({ master: [{ WorkingTag: 'A', ProcName: 'ZZ_위조서명' }] })
      .expect(401);
  });

  it('세션 시크릿이 백엔드에 배선되어 있다 (미설정이면 401이 아니라 500이 된다)', () => {
    // QA R03-1: POPNEW_SESSION_SECRET이 프론트 .env.local에만 있고 백엔드 .env에 없어
    // verifyPopSession이 순수 Error를 던져 500이 나던 결함. 배선 자체를 단언한다.
    expect(process.env.POPNEW_SESSION_SECRET).toBeTruthy();
  });

  it('GET /list는 인증 없이도 조회 가능하다 (조회는 무인증 유지 — 기존 화면 규약)', async () => {
    await request(app.getHttpServer())
      .get('/api/pd/base/process/list?withDeletable=0')
      .expect(200);
  });
});
