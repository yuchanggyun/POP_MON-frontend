import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { MonitoringProcRepository } from './monitoring.proc.repository';
import { MssqlService } from 'src/infra/mssql/mssql.service';

jest.setTimeout(30000);

const createStubLogger = (): PinoLogger =>
  ({
    setContext: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  }) as unknown as PinoLogger;

const assertProcColumns = (row: Record<string, unknown>) => {
  const hasProcColumn = Object.keys(row).some((key) => /^PROC_\d+$/.test(key));
  expect(hasProcColumn).toBe(true);
};

describe('MonitoringProcRepository (int)', () => {
  let app: INestApplication | null = null;
  let repository: MonitoringProcRepository;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          envFilePath: '.env',
        }),
      ],
      providers: [
        MssqlService,
        MonitoringProcRepository,
        { provide: PinoLogger, useValue: createStubLogger() },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();

    repository = moduleRef.get(MonitoringProcRepository);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('executes realtime SP and returns PROC_* columns', async () => {
    const rows = await repository.findRealtimeData({ factUnit: 2 });

    expect(Array.isArray(rows)).toBe(true);
    if (rows.length > 0) {
      assertProcColumns(rows[0] as unknown as Record<string, unknown>);
    }
  });

  it('executes daily SP and returns PROC_* columns', async () => {
    const today = new Date();
    const year = String(today.getFullYear());
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    const date = `${year}-${month}-${day}`;

    const rows = await repository.findDailyData({ factUnit: 2, date });

    expect(Array.isArray(rows)).toBe(true);
    if (rows.length > 0) {
      assertProcColumns(rows[0] as unknown as Record<string, unknown>);
    }
  });

  it('executes process status SP and returns expected columns', async () => {
    const rows = await repository.findProcesses({ factUnit: 2 });

    expect(Array.isArray(rows)).toBe(true);
    if (rows.length > 0) {
      const row = rows[0] as unknown as Record<string, unknown>;
      expect(row).toHaveProperty('ProcTypeName');
      expect(row).toHaveProperty('ModelSerialList');
      expect(row).toHaveProperty('StartDT');
    }
  });
});
