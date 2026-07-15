// 실DB 통합(운영 .206/evdm, 조회만). 앵커: 2026-07-14 실측 (설계 §3)
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { HedTimeGapRepository } from './time-gap.repository';

jest.setTimeout(60000);

const stubLogger = (): PinoLogger =>
  ({ setContext: jest.fn(), debug: jest.fn(), error: jest.fn(), info: jest.fn(), warn: jest.fn() }) as unknown as PinoLogger;

describe('hed time-gap repository (int)', () => {
  let app: INestApplication | null = null;
  let repo: HedTimeGapRepository;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [MssqlService, HedTimeGapRepository, { provide: PinoLogger, useValue: stubLogger() }],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    repo = moduleRef.get(HedTimeGapRepository);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('FE 20260714: 로스터 27명·활성 27명·실적 25명 (실측 앵커)', async () => {
    const r = await repo.fetchTimeGap(3, '20260714');
    expect(r.roster.length).toBe(27);
    expect(r.active.length).toBe(27);
    expect(r.actual.length).toBe(25);
  });

  it('FE 20260714: 로스터에 사원명·부서명 해석, EmpSeq 유일(_TDAEmp fan-out 없음)', async () => {
    const r = await repo.fetchTimeGap(3, '20260714');
    const ids = r.roster.map((x) => x.empSeq);
    expect(new Set(ids).size).toBe(ids.length); // 복합키 조인 누락 시 여기서 깨짐
    expect(r.roster.every((x) => x.empName.length > 0)).toBe(true);
    // 실측: 박민구·김은수는 로스터에 있고 실적에는 없음
    const actualIds = new Set(r.actual.map((x) => x.empSeq));
    const missing = r.roster.filter((x) => !actualIds.has(x.empSeq));
    expect(missing.length).toBe(2);
    expect(missing.map((m) => m.empName).sort()).toEqual(['김은수', '박민구']);
  });

  it('CP 20260714: 로스터 36·활성 28(dormant 8)·실적 13 (실측 앵커)', async () => {
    const r = await repo.fetchTimeGap(2, '20260714');
    expect(r.roster.length).toBe(36);
    expect(r.active.length).toBe(28);
    expect(r.actual.length).toBe(13);
  });

  it('FE 20260712(일): 실적 0건 — 비근무일 판정 소스', async () => {
    const r = await repo.fetchTimeGap(3, '20260712');
    expect(r.actual.length).toBe(0);
    expect(r.roster.length).toBeGreaterThan(0);
  });

  it('실적 분(minutes)은 정수·양수, FE 7/14 최빈 510 존재', async () => {
    const r = await repo.fetchTimeGap(3, '20260714');
    expect(r.actual.every((a) => Number.isInteger(a.minutes) && a.minutes >= 0)).toBe(true);
    expect(r.actual.some((a) => a.minutes === 510)).toBe(true);
  });
});
