import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from '../../infra/mssql/mssql.service';
import { AuthRepository } from './auth.repository';

jest.setTimeout(30000);

const stubLogger = (): PinoLogger =>
  ({ setContext: jest.fn(), debug: jest.fn(), error: jest.fn(), info: jest.fn(), warn: jest.fn() }) as unknown as PinoLogger;

describe('auth repository (int)', () => {
  let app: INestApplication | null = null;
  let repo: AuthRepository;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [MssqlService, AuthRepository, { provide: PinoLogger, useValue: stubLogger() }],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    repo = moduleRef.get(AuthRepository);
  });

  afterAll(async () => { if (app) await app.close(); });

  it('실계정(1109001) 조회 — 유창균/UserSeq 603/128-hex LoginPwd', async () => {
    const u = await repo.findUser(1, '1109001');
    expect(u).not.toBeNull();
    expect(u!.userName).toBe('유창균');
    expect(u!.userSeq).toBe(603);
    expect(u!.loginPwd).toHaveLength(128);
    expect(u!.companySeq).toBe(1);
    expect(typeof u!.empSeq).toBe('number');
    expect(typeof u!.userType === 'string' || u!.userType === null).toBe(true);
    expect(typeof u!.userName).toBe('string');
    expect(typeof u!.userlimitDate).toBe('string'); // 운영 컬럼이 문자열임을 실증
  });

  it('미존재 ID → null', async () => {
    const u = await repo.findUser(1, '__no_such_user__');
    expect(u).toBeNull();
  });
});
