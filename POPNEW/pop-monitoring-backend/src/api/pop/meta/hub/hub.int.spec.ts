// 실DB 통합(허브 집계): .206 조회 전용, 쓰기 0. steps/usage/violations가 실측치와 정합하는지 검증.
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { TemplateVerRepository } from '../template-ver/template-ver.repository';
import { HubRepository } from './hub.repository';

jest.setTimeout(30000);
const stub = (): PinoLogger =>
  ({ setContext: jest.fn(), debug: jest.fn(), error: jest.fn(), info: jest.fn(), warn: jest.fn() }) as unknown as PinoLogger;

describe('hub (int)', () => {
  let app: INestApplication | null = null;
  let repo: HubRepository;

  beforeAll(async () => {
    const m = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [MssqlService, TemplateVerRepository, HubRepository, { provide: PinoLogger, useValue: stub() }],
    }).compile();
    app = m.createNestApplication();
    await app.init();
    repo = m.get(HubRepository);
  });
  afterAll(async () => { if (app) await app.close(); });

  it('steps: locations ≈50±10, templates ≈42±5 (.206 실측 오더)', async () => {
    const result = await repo.summary();
    expect(result.steps.locations).toBeGreaterThanOrEqual(40);
    expect(result.steps.locations).toBeLessThanOrEqual(60);
    expect(result.steps.templates).toBeGreaterThanOrEqual(37);
    expect(result.steps.templates).toBeLessThanOrEqual(47);
  });

  it('usage: TemplateSeq 33이 존재하고 planCount가 최상위권(>=300)', async () => {
    const result = await repo.summary();
    const row = result.usage.find((u) => u.templateSeq === 33);
    expect(row).toBeDefined();
    expect(row!.planCount).toBeGreaterThanOrEqual(300);
  });

  it('violations: 예외 없이 배열을 반환한다', async () => {
    const result = await repo.summary();
    expect(Array.isArray(result.violations)).toBe(true);
  });
});
